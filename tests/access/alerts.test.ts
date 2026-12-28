import { randomUUID } from "node:crypto";
import { RealtimeClient } from "@supabase/supabase-js";
import { beforeAll, expect, test, vi } from "vitest";
import { sign } from "@/lib/alerts";
import { admin, must, person, stack, type Person } from "./local";

const later: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (job: () => unknown) => { later.push(job); } }));
const { POST } = await import("@/app/api/webhooks/alerts/route");

const SECRET = "a-test-secret-of-at-least-32-characters";
let company_id: string, client: Person, tech: Person;

beforeAll(async () => {
  for (const [name, value] of Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: stack.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: stack.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: stack.SERVICE_ROLE_KEY,
    ALERT_WEBHOOK_SECRET: SECRET, AI_MODE: "sample",
  })) vi.stubEnv(name, value);
  company_id = (await must(admin.from("companies").insert({ name: randomUUID() }).select("id").single())).id;
  [client, tech] = await Promise.all([person({ role: "client", company_id }), person({ role: "technician", company_id: null })]);
});

const alert = (changes = {}) => ({
  external_id: randomUUID(), company_id, device: "SERVER-01", alert_type: "disk_space", message: "Drive C: is 95% full", occurred_at: "2027-01-04T08:15:00Z", ...changes,
});
async function send(data: object, { secret = SECRET, age = 0 } = {}) {
  const body = JSON.stringify(data);
  const timestamp = String(Math.floor(Date.now() / 1000) - age);
  const response = await POST(new Request("http://test/api/webhooks/alerts", {
    method: "POST", body, headers: { "x-triagedesk-timestamp": timestamp, "x-triagedesk-signature": sign(secret, timestamp, body) },
  }));
  return { status: response.status, ...await response.json() as { ticket?: string; duplicate?: boolean; error?: string } };
}
const count = async () => (await must(admin.from("tickets").select("id").eq("company_id", company_id))).length;

test("a signed alert becomes a ticket with an AI draft that only technicians see", async () => {
  const { status, ticket } = await send(alert());
  expect(status).toBe(201);
  await Promise.all(later.splice(0).map((job) => job()));
  const saved = await must(tech.db.from("tickets").select("title, source, created_by, status, triage:ticket_triage(mode)").eq("reference", ticket).single());
  expect(saved).toEqual({ title: "SERVER-01: Drive C: is 95% full", source: "alert", created_by: null, status: "new", triage: [{ mode: "sample" }] });
  expect(await must(client.db.from("ticket_triage").select())).toEqual([]);
});

test("bad and old signatures, and wrong data, save nothing", async () => {
  const before = await count();
  expect((await send(alert(), { secret: "another-secret-of-at-least-32-characters" })).status).toBe(401);
  expect((await send(alert(), { age: 301 })).status).toBe(401);
  expect((await send(alert({ device: "" }))).status).toBe(422);
  const unknown = alert({ company_id: randomUUID() });
  expect((await send(unknown)).status).toBe(422);
  expect(await must(admin.from("alert_receipts").select().eq("external_id", unknown.external_id))).toEqual([]);
  expect(await count()).toBe(before);
});

test("the same alert sent many times, even all at once, makes one ticket", async () => {
  const before = await count();
  later.length = 0;
  const same = alert();
  const answers = [...await Promise.all([1, 2, 3, 4, 5].map(() => send(same))), await send(same)];
  expect(new Set(answers.map(({ ticket }) => ticket)).size).toBe(1);
  expect(answers.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
  expect(await count()).toBe(before + 1);
  expect(later).toHaveLength(1);
});

test("nobody signed in can make alert tickets directly", async () => {
  for (const { db } of [client, tech]) {
    const { error } = await db.rpc("receive_alert", { alert_id: randomUUID(), company: company_id, alert_title: "x", alert_description: "x" });
    expect(error?.code).toBe("42501");
  }
});

test("a visitor hears that tickets changed, learns nothing about them, and cannot send the signal", async () => {
  const listen = async () => {
    const socket = new RealtimeClient(`${stack.API_URL.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: stack.ANON_KEY }, accessToken: async () => stack.ANON_KEY });
    const heard: unknown[] = [];
    const channel = socket.channel("tickets", { config: { private: true, broadcast: { ack: true } } }).on("broadcast", { event: "*" }, ({ event, payload }) => heard.push([event, Object.keys(payload)]));
    await new Promise<void>((resolve, reject) => channel.subscribe((status, error) => { if (status === "SUBSCRIBED") resolve(); else if (status !== "CLOSED") reject(error ?? new Error(`${status}. Is Realtime running? npm run db:stop, then npm run db:start`)); }));
    return { socket, channel, heard };
  };
  const [first, second] = await Promise.all([listen(), listen()]);
  try {
    await first.channel.send({ type: "broadcast", event: "forged", payload: {} });
    // Realtime can miss signals for a few seconds after its first listener arrives, so keep changing the ticket.
    const { id } = await must(client.db.from("tickets").insert({ title: "Secret title", description: "Help" }).select("id").single());
    await vi.waitFor(async () => {
      await must(tech.db.from("tickets").update({ status: "in_progress" }).eq("id", id).select("id"));
      expect(second.heard).toContainEqual(["changed", ["id"]]);
    }, { timeout: 25_000, interval: 1000 });
    expect(second.heard.filter((item) => (item as string[])[0] !== "changed")).toEqual([]);
  } finally {
    await Promise.all([first, second].map(({ socket }) => socket.disconnect()));
  }
}, 40_000);

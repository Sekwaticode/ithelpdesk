import { randomUUID } from "node:crypto";
import { beforeAll, expect, test, vi } from "vitest";
import { sampleTriage } from "@/lib/triage/sample";
import { triageTicket } from "@/lib/triage/run";
import { admin, must, person, stack, type Person } from "./local";

const DENIED = "42501";
const ALREADY_DECIDED = "23505";
const generate = async () => ({ ...sampleTriage({ title: "print", description: "" }), mode: "sample" as const });
let company_id: string, client: Person, tech: Person;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", stack.API_URL);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", stack.ANON_KEY);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", stack.SERVICE_ROLE_KEY);
  vi.spyOn(console, "error").mockImplementation(() => {});
  company_id = (await must(admin.from("companies").insert({ name: randomUUID() }).select("id").single())).id;
  [client, tech] = await Promise.all([person({ role: "client", company_id }), person({ role: "technician", company_id: null })]);
});

/** Added directly, because the hourly limit on clients is not what these tests are about. */
const ticket = async (): Promise<string> => (await must(admin.from("tickets")
  .insert({ title: "Printer", description: "Help", company_id, created_by: client.id }).select("id").single())).id;
const events = async (ticket_id: string) => (await must(admin.from("ticket_events").select("event_type, actor_id, details").eq("ticket_id", ticket_id)));
const bodies = async (ticket_id: string) => (await must(client.db.from("messages").select("body").eq("ticket_id", ticket_id))).map((m) => m.body);
const approve = (who: Person, id: string, reply = "Edited reply") =>
  who.db.rpc("approve_draft", { ticket: id, reply, new_priority: "high", new_category: "hardware" });

test("a draft stays hidden from the client and changes nothing until a technician approves it", async () => {
  const id = await ticket();
  expect(await triageTicket(id, generate)).toBe(true);
  expect(await must(client.db.from("ticket_triage").select())).toEqual([]);
  expect(await bodies(id)).toEqual([]);
  expect(await must(client.db.from("tickets").select("priority, category, status").eq("id", id).single()))
    .toEqual({ priority: "normal", category: "other", status: "new" });

  expect((await approve(tech, id)).error).toBeNull();
  expect(await bodies(id)).toEqual(["Edited reply"]);
  expect(await must(admin.from("messages").select("author_id").eq("ticket_id", id).single())).toEqual({ author_id: tech.id });
  expect(await must(client.db.from("tickets").select("priority, category").eq("id", id).single())).toEqual({ priority: "high", category: "hardware" });
  const log = await events(id);
  expect(log.map((e) => e.event_type).sort()).toEqual(["category_changed", "draft_approved", "priority_changed", "triage_ready"]);
  expect(log.find((e) => e.event_type === "draft_approved")).toMatchObject({ actor_id: tech.id, details: { edited: true } });
});

test("a client cannot approve, discard, request or write triage", async () => {
  const id = await ticket();
  await triageTicket(id, generate);
  expect((await approve(client, id)).error?.code).toBe(DENIED);
  expect((await client.db.rpc("discard_draft", { ticket: id })).error?.code).toBe(DENIED);
  expect((await client.db.rpc("request_triage", { ticket: id })).error?.code).toBe(DENIED);
  expect((await client.db.from("ticket_triage").insert({ ticket_id: id, ...await generate() })).error?.code).toBe(DENIED);
  expect(await bodies(id)).toEqual([]);
});

test("clicking approve several times sends one reply", async () => {
  const id = await ticket();
  await triageTicket(id, generate);
  const results = await Promise.all([1, 2, 3, 4].map(() => approve(tech, id)));
  expect(results.filter((r) => !r.error)).toHaveLength(1);
  for (const { error } of results) if (error) expect(error.code).toBe(ALREADY_DECIDED);
  expect(await bodies(id)).toHaveLength(1);
});

test("a discarded draft can no longer be sent", async () => {
  const id = await ticket();
  await triageTicket(id, generate);
  expect((await tech.db.rpc("discard_draft", { ticket: id })).error).toBeNull();
  expect((await approve(tech, id)).error?.code).toBe(ALREADY_DECIDED);
  expect(await bodies(id)).toEqual([]);
});

test("when the AI fails, the ticket stays, nothing is saved, and a technician can retry", async () => {
  const id = await ticket();
  expect(await triageTicket(id, async () => { throw new Error("down"); })).toBe(false);
  // An answer the database would refuse must not be saved either.
  expect(await triageTicket(id, async () => ({ ...await generate(), priority: "critical" as never }))).toBe(false);
  expect(await must(tech.db.from("tickets").select("id").eq("id", id))).toHaveLength(1);
  expect(await must(tech.db.from("ticket_triage").select("id").eq("ticket_id", id))).toEqual([]);
  expect((await events(id)).map((e) => e.event_type)).toEqual(["triage_failed", "triage_failed"]);

  expect((await tech.db.rpc("request_triage", { ticket: id })).error).toBeNull();
  expect((await tech.db.rpc("request_triage", { ticket: id })).error?.code).toBe("PT409");
  expect(await triageTicket(id, generate)).toBe(true);
  expect((await tech.db.rpc("request_triage", { ticket: id })).error?.code).toBe("P0002");
});

test("a technician can ask for triage twenty times an hour", async () => {
  const busy = await person({ role: "technician", company_id: null });
  const earlier = await ticket();
  await must(admin.from("ticket_events").insert(Array.from({ length: 19 }, () => ({ ticket_id: earlier, actor_id: busy.id, event_type: "triage_requested" }))).select());
  expect((await busy.db.rpc("request_triage", { ticket: await ticket() })).error).toBeNull();
  expect((await busy.db.rpc("request_triage", { ticket: await ticket() })).error?.code).toBe("PT429");
});

test("status changes are logged, and technicians cannot forge the log", async () => {
  const id = await ticket();
  await must(tech.db.from("tickets").update({ status: "resolved" }).eq("id", id).select());
  expect(await events(id)).toEqual([{ event_type: "status_changed", actor_id: tech.id, details: { from: "new", to: "resolved" } }]);
  expect((await tech.db.from("ticket_events").insert({ ticket_id: id, event_type: "draft_approved" })).error?.code).toBe(DENIED);
});

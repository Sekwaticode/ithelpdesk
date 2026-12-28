import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { admin, must, person, type Person } from "./local";

const report = { title: "Broken", description: "Help" };
let company_id: string, client: Person, colleague: Person, tech: Person;

beforeAll(async () => {
  company_id = (await must(admin.from("companies").insert({ name: randomUUID() }).select("id").single())).id;
  [client, colleague, tech] = await Promise.all([
    person({ role: "client", company_id }), person({ role: "client", company_id }), person({ role: "technician", company_id: null }),
  ]);
});

const open = (who = client) => must(who.db.from("tickets").insert(report).select().single());

test("a client reports a problem, a technician replies, and the client reads it", async () => {
  const ticket = await open();
  await must(tech.db.from("messages").insert({ ticket_id: ticket.id, body: "On it" }).select());
  await must(client.db.from("messages").insert({ ticket_id: ticket.id, body: "Thanks" }).select());
  const messages = await must(client.db.from("messages").select("body, author_id, author:profiles(full_name)").eq("ticket_id", ticket.id).order("created_at"));
  expect(messages.map((m) => [m.body, m.author_id])).toEqual([["On it", tech.id], ["Thanks", client.id]]);
  // Clients do not get to read technicians' profiles.
  expect(messages[0].author).toBeNull();
  const after = await must(client.db.from("tickets").select("updated_at").eq("id", ticket.id).single());
  expect(Date.parse(after.updated_at)).toBeGreaterThan(Date.parse(ticket.updated_at));
});

test("a technician changes the status, and the resolved time follows it", async () => {
  const { id } = await open();
  const set = async (status: string) =>
    must(tech.db.from("tickets").update({ status }).eq("id", id).select("status, resolved_at").single());
  expect(await set("resolved")).toEqual({ status: "resolved", resolved_at: expect.any(String) });
  expect(await set("in_progress")).toEqual({ status: "in_progress", resolved_at: null });
  expect((await tech.db.from("tickets").update({ status: "nonsense" }).eq("id", id)).error).not.toBeNull();
});

test("technicians cannot rewrite what a client wrote", async () => {
  const { id } = await open();
  for (const change of [{ title: "x" }, { description: "x" }, { created_by: tech.id }, { reference: "TD-1" }]) {
    expect((await tech.db.from("tickets").update(change).eq("id", id)).error?.code, JSON.stringify(change)).toBe("42501");
  }
});

test("one person can open ten tickets an hour, even all at once", async () => {
  const results = await Promise.all(Array.from({ length: 13 }, () => colleague.db.from("tickets").insert(report)));
  expect(results.filter((r) => !r.error)).toHaveLength(10);
  for (const { error, status } of results.filter((r) => r.error)) expect([error?.code, status]).toEqual(["PT429", 429]);
  expect((await client.db.from("tickets").insert(report)).error).toBeNull();
});

test("a client's reply puts a waiting or resolved ticket back in progress, and a technician's does not", async () => {
  const { id } = await must(admin.from("tickets").insert({ ...report, company_id, created_by: client.id }).select("id").single());
  const state = async () => must(client.db.from("tickets").select("status, resolved_at").eq("id", id).single());
  const say = (who: Person) => must(who.db.from("messages").insert({ ticket_id: id, body: "Hello" }).select());
  await say(client);
  expect((await state()).status).toBe("new");
  for (const status of ["waiting_on_client", "resolved"]) {
    await must(tech.db.from("tickets").update({ status }).eq("id", id).select());
    await say(tech);
    expect((await state()).status).toBe(status);
    await say(client);
    expect(await state()).toEqual({ status: "in_progress", resolved_at: null });
  }
});

test("demo accounts cannot change their email or password, but can still sign in", async () => {
  const visitor = await person({ role: "technician", company_id: null });
  expect((await visitor.db.auth.updateUser({ password: randomUUID() })).error).not.toBeNull();
  expect((await visitor.db.auth.updateUser({ email: `${randomUUID()}@example.com` })).error).not.toBeNull();
  const { email } = (await visitor.db.auth.getUser()).data.user!;
  expect(email).toMatch(/@example\.com$/);
  await must(visitor.db.from("tickets").select("id").limit(1));
});

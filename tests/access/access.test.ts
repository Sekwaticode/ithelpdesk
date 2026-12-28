import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, test } from "vitest";
import { admin, must, person, visitor, type Person } from "./local";

const DENIED = "42501"; // Postgres: insufficient privilege
const TABLES = ["companies", "profiles", "tickets", "ticket_triage", "messages", "ticket_events", "alert_receipts"];

let companyA: string, companyB: string, ticketA: string, ticketB: string;
let alice: Person, bob: Person, tech: Person, stranger: Person;

beforeAll(async () => {
  [companyA, companyB] = (await must(admin.from("companies").insert([{ name: randomUUID() }, { name: randomUUID() }]).select()))
    .map((row) => row.id);
  [alice, bob, tech, stranger] = await Promise.all([
    person({ role: "client", company_id: companyA }), person({ role: "client", company_id: companyB }),
    person({ role: "technician", company_id: null }), person(),
  ]);
  const open = async (who: Person) =>
    (await must(who.db.from("tickets").insert({ title: "Broken", description: "Help" }).select().single())).id;
  [ticketA, ticketB] = await Promise.all([open(alice), open(bob)]);
  for (const ticket_id of [ticketA, ticketB]) {
    await must(admin.from("messages").insert({ ticket_id, author_id: tech.id, body: "Hello" }).select());
    await must(admin.from("ticket_events").insert({ ticket_id, event_type: "test" }).select());
    await must(admin.from("alert_receipts").insert({ ticket_id, external_id: randomUUID() }).select());
    await must(admin.from("ticket_triage").insert({
      ticket_id, category: "other", priority: "normal", summary: "s", suggested_fix: ["x"], draft_reply: "secret draft",
      confidence: "low", mode: "sample",
    }).select());
  }
});

describe("one company cannot reach another", () => {
  test("a client sees only their own company's tickets", async () => {
    expect((await must(alice.db.from("tickets").select("id"))).map((t) => t.id)).toEqual([ticketA]);
    expect(await must(alice.db.from("tickets").select("id").eq("id", ticketB))).toEqual([]);
  });

  test("a client sees only their own company's messages, companies and people", async () => {
    expect((await must(alice.db.from("messages").select("ticket_id"))).map((m) => m.ticket_id)).toEqual([ticketA]);
    expect((await must(alice.db.from("companies").select("id"))).map((c) => c.id)).toEqual([companyA]);
    expect((await must(alice.db.from("profiles").select("id"))).map((p) => p.id)).toEqual([alice.id]);
  });

  test("a client cannot write on another company's ticket", async () => {
    const { error } = await alice.db.from("messages").insert({ ticket_id: ticketB, body: "hi" });
    expect(error?.code).toBe(DENIED);
  });
});

describe("what clients may never do", () => {
  test("read AI drafts, the audit log or alert receipts", async () => {
    expect(await must(alice.db.from("ticket_triage").select())).toEqual([]);
    expect(await must(alice.db.from("ticket_events").select())).toEqual([]);
    expect((await alice.db.from("alert_receipts").select()).error?.code).toBe(DENIED);
  });

  test("change their own role or company", async () => {
    for (const change of [{ role: "technician", company_id: null }, { company_id: companyB }]) {
      expect((await alice.db.from("profiles").update(change).eq("id", alice.id)).error?.code).toBe(DENIED);
    }
    // People can edit their own auth metadata, so it must have no effect on access.
    await alice.db.auth.updateUser({ data: { role: "technician", company_id: companyB } });
    await alice.db.auth.refreshSession();
    expect((await must(alice.db.from("tickets").select("id"))).map((t) => t.id)).toEqual([ticketA]);
  });

  test("choose a ticket's company, author, source, status or priority", async () => {
    const forged = [{ company_id: companyB }, { created_by: bob.id }, { source: "alert" }, { status: "resolved" }, { priority: "urgent" }];
    for (const extra of forged) {
      const { error } = await alice.db.from("tickets").insert({ title: "x", description: "x", ...extra });
      expect(error?.code, JSON.stringify(extra)).toBe(DENIED);
    }
  });

  test("update or delete tickets, or post as someone else", async () => {
    expect(await must(alice.db.from("tickets").update({ status: "resolved" }).eq("id", ticketA).select())).toEqual([]);
    expect((await must(admin.from("tickets").select("status").eq("id", ticketA).single())).status).toBe("new");
    expect(await must(alice.db.from("tickets").update({ priority: "urgent" }).eq("id", ticketA).select())).toEqual([]);
    expect((await alice.db.from("tickets").delete().eq("id", ticketA)).error?.code).toBe(DENIED);
    const forged = { ticket_id: ticketA, body: "x", author_id: tech.id };
    expect((await alice.db.from("messages").insert(forged)).error?.code).toBe(DENIED);
  });
});

test("the database fills in a new ticket's protected fields", async () => {
  const ticket = await must(admin.from("tickets").select().eq("id", ticketA).single());
  expect(ticket).toMatchObject({
    company_id: companyA, created_by: alice.id, source: "client", status: "new", priority: "normal",
    reference: expect.stringMatching(/^TD-\d{4,}$/),
  });
});

test("technicians see every company but cannot rewrite the audit log", async () => {
  const seen = (await must(tech.db.from("tickets").select("id").in("id", [ticketA, ticketB]))).map((t) => t.id);
  expect(seen.sort()).toEqual([ticketA, ticketB].sort());
  expect(await must(tech.db.from("ticket_triage").select("id").in("ticket_id", [ticketA, ticketB]))).toHaveLength(2);
  expect((await tech.db.from("ticket_events").delete().eq("ticket_id", ticketA)).error?.code).toBe(DENIED);
  expect((await tech.db.from("ticket_events").update({ event_type: "x" }).eq("ticket_id", ticketA)).error?.code).toBe(DENIED);
});

test("visitors who are not signed in can reach no table", async () => {
  for (const table of TABLES) expect((await visitor.from(table).select()).error?.code, table).toBe(DENIED);
});

test("an account without a profile sees nothing and cannot open tickets", async () => {
  for (const table of TABLES.filter((name) => name !== "alert_receipts")) {
    expect(await must(stranger.db.from(table).select()), table).toEqual([]);
  }
  expect((await stranger.db.from("tickets").insert({ title: "x", description: "x" })).error).not.toBeNull();
});

test("nobody can sign up without being invited", async () => {
  const { error } = await visitor.auth.signUp({ email: `${randomUUID()}@example.com`, password: randomUUID() });
  expect(error?.code).toBe("signup_disabled");
});

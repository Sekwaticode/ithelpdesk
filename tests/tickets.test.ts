import assert from "node:assert/strict";
import { test } from "node:test";
import { PAGE_SIZE, addComment, countViews, createTicket, getEntries, getTicket, listTickets, updateTicket } from "../src/lib/tickets.ts";
import { setRole } from "../src/lib/users.ts";
import { admin, agent, alice, bob, db, input } from "./setup.ts";

test("requesters see only their own tickets", async () => {
  const id = await createTicket(db, alice, input);
  assert.ok(await getTicket(db, alice, id));
  assert.ok(await getTicket(db, agent, id));
  assert.equal(await getTicket(db, bob, id), undefined);
  assert.equal((await listTickets(db, bob, { view: "all" })).total, 0);
  assert.equal((await countViews(db, bob)).all, 0);
  assert.equal((await countViews(db, alice)).active, 1);
  await assert.rejects(getEntries(db, bob, id), /not found/);
  await assert.rejects(addComment(db, bob, id, { body: "hi", internal: false }), /not found/);
});

test("requesters cannot update tickets or touch internal notes", async () => {
  const id = await createTicket(db, alice, input);
  await assert.rejects(updateTicket(db, alice, id, { status: "closed", priority: "low", category: "other", assigneeId: null }), /staff/);
  await assert.rejects(addComment(db, alice, id, { body: "x", internal: true }), /staff/);
  await addComment(db, agent, id, { body: "secret", internal: true });
  assert.equal((await getEntries(db, alice, id)).length, 0);
  assert.equal((await getEntries(db, agent, id)).length, 1);
});

test("updates record history and move the deadline", async () => {
  const id = await createTicket(db, alice, input, "2026-01-01T00:00:00.000Z");
  await updateTicket(db, agent, id, { status: "in_progress", priority: "urgent", category: "hardware", assigneeId: agent.id });
  const ticket = (await getTicket(db, agent, id))!;
  assert.equal(ticket.assignee_name, "Agent");
  assert.equal(ticket.due_at, "2026-01-01T04:00:00.000Z");
  assert.equal((await getEntries(db, alice, id)).length, 3);
  assert.equal((await countViews(db, agent)).mine, 1);
  assert.equal((await countViews(db, agent)).overdue, 1);
  const same = { status: "in_progress", priority: "urgent", category: "hardware" };
  await assert.rejects(updateTicket(db, agent, id, { ...same, assigneeId: alice.id }), /valid assignee/);
  await assert.rejects(updateTicket(db, agent, id, { ...same, status: "bogus", assigneeId: null }), /valid status/);
});

test("a requester's reply reopens a resolved ticket but not a closed one", async () => {
  const id = await createTicket(db, alice, input);
  const set = (status: string) => updateTicket(db, agent, id, { status, priority: "medium", category: "hardware", assigneeId: null });
  await set("resolved");
  await addComment(db, agent, id, { body: "Fixed?", internal: false });
  assert.equal((await getTicket(db, alice, id))?.status, "resolved");
  await addComment(db, alice, id, { body: "Still broken", internal: false });
  assert.equal((await getTicket(db, alice, id))?.status, "open");
  await set("closed");
  await assert.rejects(addComment(db, alice, id, { body: "Hello?", internal: false }), /closed/);
});

test("search treats wildcards literally, and filters and pages", async () => {
  for (let i = 0; i < PAGE_SIZE + 1; i++) await createTicket(db, alice, input);
  const id = await createTicket(db, alice, { ...input, title: "Disk 100% full", priority: "high" });
  assert.deepEqual((await listTickets(db, agent, { view: "active", q: "%" })).tickets.map((t) => t.id), [id]);
  assert.deepEqual((await listTickets(db, agent, { view: "all", q: `#${id}` })).tickets.map((t) => t.id), [id]);
  assert.equal((await listTickets(db, agent, { view: "all", priority: "high" })).total, 1);
  const last = await listTickets(db, agent, { view: "all", page: 99 });
  assert.equal(last.page, 2);
  assert.equal(last.tickets.length, 2);
});

test("demoting an agent returns their active tickets to the queue", async () => {
  const id = await createTicket(db, alice, input);
  await updateTicket(db, agent, id, { status: "open", priority: "medium", category: "hardware", assigneeId: agent.id });
  await setRole(db, admin, agent.id, "requester");
  assert.equal((await getTicket(db, admin, id))?.assignee_id, null);
});

test("ids Postgres cannot hold are treated as missing", async () => {
  for (const id of [NaN, -1, 1.5, 3_000_000_000]) assert.equal(await getTicket(db, agent, id), undefined);
  const id = await createTicket(db, alice, input);
  const change = { status: "open", priority: "medium", category: "hardware" };
  for (const assigneeId of [NaN, 3_000_000_000]) {
    await assert.rejects(updateTicket(db, agent, id, { ...change, assigneeId }), /valid assignee/);
  }
});

test("a failed transaction changes nothing, and search ignores case", async () => {
  const id = await createTicket(db, alice, { ...input, title: "Nul\0 byte" });
  await assert.rejects(db.transaction(async (tx) => {
    await addComment(tx, alice, id, { body: "lost", internal: false });
    throw new Error("stop");
  }), /stop/);
  assert.equal((await getEntries(db, alice, id)).length, 0);
  assert.equal((await listTickets(db, agent, { view: "all", q: "NUL BYTE" })).total, 1);
});

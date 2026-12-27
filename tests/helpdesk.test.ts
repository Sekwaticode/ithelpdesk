import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { openDb, type Db } from "../src/lib/db.ts";
import { PAGE_SIZE, addComment, countViews, createTicket, getEntries, getTicket, listTickets, updateTicket } from "../src/lib/tickets.ts";
import { authenticate, createSession, deleteSession, listUsers, registerUser, resetPassword, sessionUser, setRole, type User } from "../src/lib/users.ts";

const password = "correct horse";
const input = { title: "Broken laptop", description: "It won't start", category: "hardware", priority: "medium" };
let db: Db, admin: User, agent: User, alice: User, bob: User;

const register = (name: string) => registerUser(db, { name, email: `${name}@example.com`, password });

beforeEach(async () => {
  db = openDb(":memory:");
  admin = await register("Admin");
  agent = await register("Agent");
  alice = await register("Alice");
  bob = await register("Bob");
  setRole(db, admin, agent.id, "agent");
  agent.role = "agent";
});

test("only the first account becomes admin", () => {
  assert.equal(admin.role, "admin");
  assert.equal(alice.role, "requester");
});

test("registration rejects duplicates, bad emails and short passwords", async () => {
  await assert.rejects(registerUser(db, { name: "A", email: "ALICE@example.com", password }), /already exists/);
  await assert.rejects(registerUser(db, { name: "A", email: "nope", password }), /valid email/);
  await assert.rejects(registerUser(db, { name: "A", email: "a@example.com", password: "short" }), /at least 10/);
});

test("sign-in, sessions and sign-out", async () => {
  assert.equal((await authenticate(db, " Alice@Example.com ", password)).id, alice.id);
  await assert.rejects(authenticate(db, "alice@example.com", "wrong password"), /Incorrect/);
  await assert.rejects(authenticate(db, "nobody@example.com", password), /Incorrect/);
  const { token } = createSession(db, alice.id);
  assert.equal(sessionUser(db, token)?.id, alice.id);
  deleteSession(db, token);
  assert.equal(sessionUser(db, token), undefined);
  const expired = createSession(db, alice.id).token;
  db.exec("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'");
  assert.equal(sessionUser(db, expired), undefined);
});

test("repeated wrong passwords are blocked, even in parallel", async () => {
  const tries = await Promise.allSettled(Array.from({ length: 12 }, () => authenticate(db, "bob@example.com", "wrong password")));
  const blocked = tries.filter((t) => t.status === "rejected" && /Too many/.test(t.reason.message));
  assert.equal(blocked.length, 2);
  await assert.rejects(authenticate(db, "bob@example.com", password), /Too many/);
});

test("requesters see only their own tickets", () => {
  const id = createTicket(db, alice, input);
  assert.ok(getTicket(db, alice, id));
  assert.ok(getTicket(db, agent, id));
  assert.equal(getTicket(db, bob, id), undefined);
  assert.equal(listTickets(db, bob, { view: "all" }).total, 0);
  assert.equal(countViews(db, bob).all, 0);
  assert.equal(countViews(db, alice).active, 1);
  assert.throws(() => getEntries(db, bob, id), /not found/);
  assert.throws(() => addComment(db, bob, id, { body: "hi", internal: false }), /not found/);
});

test("requesters cannot update tickets or touch internal notes", () => {
  const id = createTicket(db, alice, input);
  assert.throws(() => updateTicket(db, alice, id, { status: "closed", priority: "low", category: "other", assigneeId: null }), /staff/);
  assert.throws(() => addComment(db, alice, id, { body: "x", internal: true }), /staff/);
  addComment(db, agent, id, { body: "secret", internal: true });
  assert.equal(getEntries(db, alice, id).length, 0);
  assert.equal(getEntries(db, agent, id).length, 1);
});

test("updates record history and move the deadline", () => {
  const id = createTicket(db, alice, input, "2026-01-01T00:00:00.000Z");
  updateTicket(db, agent, id, { status: "in_progress", priority: "urgent", category: "hardware", assigneeId: agent.id });
  const ticket = getTicket(db, agent, id)!;
  assert.equal(ticket.assignee_name, "Agent");
  assert.equal(ticket.due_at, "2026-01-01T04:00:00.000Z");
  assert.equal(getEntries(db, alice, id).length, 3);
  assert.equal(countViews(db, agent).mine, 1);
  assert.equal(countViews(db, agent).overdue, 1);
  const same = { status: "in_progress", priority: "urgent", category: "hardware" };
  assert.throws(() => updateTicket(db, agent, id, { ...same, assigneeId: alice.id }), /valid assignee/);
  assert.throws(() => updateTicket(db, agent, id, { ...same, status: "bogus", assigneeId: null }), /valid status/);
});

test("a requester's reply reopens a resolved ticket but not a closed one", () => {
  const id = createTicket(db, alice, input);
  const set = (status: string) => updateTicket(db, agent, id, { status, priority: "medium", category: "hardware", assigneeId: null });
  set("resolved");
  addComment(db, agent, id, { body: "Fixed?", internal: false });
  assert.equal(getTicket(db, alice, id)?.status, "resolved");
  addComment(db, alice, id, { body: "Still broken", internal: false });
  assert.equal(getTicket(db, alice, id)?.status, "open");
  set("closed");
  assert.throws(() => addComment(db, alice, id, { body: "Hello?", internal: false }), /closed/);
});

test("search treats wildcards literally, and filters and pages", () => {
  for (let i = 0; i < PAGE_SIZE + 1; i++) createTicket(db, alice, input);
  const id = createTicket(db, alice, { ...input, title: "Disk 100% full", priority: "high" });
  assert.deepEqual(listTickets(db, agent, { view: "active", q: "%" }).tickets.map((t) => t.id), [id]);
  assert.deepEqual(listTickets(db, agent, { view: "all", q: `#${id}` }).tickets.map((t) => t.id), [id]);
  assert.equal(listTickets(db, agent, { view: "all", priority: "high" }).total, 1);
  const last = listTickets(db, agent, { view: "all", page: 99 });
  assert.equal(last.page, 2);
  assert.equal(last.tickets.length, 2);
});

test("user management is admin-only and keeps one admin", async () => {
  assert.throws(() => listUsers(db, agent), /admins/);
  assert.throws(() => setRole(db, agent, agent.id, "admin"), /admins/);
  await assert.rejects(resetPassword(db, agent, alice.id, "new password 1"), /admins/);
  assert.throws(() => setRole(db, admin, admin.id, "agent"), /at least one admin/);
});

test("demoting an agent returns their active tickets to the queue", () => {
  const id = createTicket(db, alice, input);
  updateTicket(db, agent, id, { status: "open", priority: "medium", category: "hardware", assigneeId: agent.id });
  setRole(db, admin, agent.id, "requester");
  assert.equal(getTicket(db, admin, id)?.assignee_id, null);
});

test("a password reset signs the user out", async () => {
  const { token } = createSession(db, alice.id);
  await resetPassword(db, admin, alice.id, "new password 1");
  assert.equal(sessionUser(db, token), undefined);
  assert.equal((await authenticate(db, "alice@example.com", "new password 1")).id, alice.id);
});

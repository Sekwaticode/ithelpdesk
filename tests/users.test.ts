import assert from "node:assert/strict";
import { test } from "node:test";
import { authenticate, createSession, deleteSession, listUsers, registerUser, resetPassword, sessionUser, setRole } from "../src/lib/users.ts";
import { admin, agent, alice, db, password } from "./setup.ts";

test("only the first account becomes admin", async () => {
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
  const { token } = await createSession(db, alice.id);
  assert.equal((await sessionUser(db, token))?.id, alice.id);
  await deleteSession(db, token);
  assert.equal(await sessionUser(db, token), undefined);
  const expired = (await createSession(db, alice.id)).token;
  await db.query("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'");
  assert.equal(await sessionUser(db, expired), undefined);
});

test("repeated wrong passwords are blocked, even in parallel", async () => {
  const tries = await Promise.allSettled(Array.from({ length: 12 }, () => authenticate(db, "bob@example.com", "wrong password")));
  const blocked = tries.filter((t) => t.status === "rejected" && /Too many/.test(t.reason.message));
  assert.equal(blocked.length, 2);
  await assert.rejects(authenticate(db, "bob@example.com", password), /Too many/);
});

test("user management is admin-only and keeps one admin", async () => {
  await assert.rejects(listUsers(db, agent), /admins/);
  await assert.rejects(setRole(db, agent, agent.id, "admin"), /admins/);
  await assert.rejects(resetPassword(db, agent, alice.id, "new password 1"), /admins/);
  await assert.rejects(setRole(db, admin, admin.id, "agent"), /at least one admin/);
});

test("a password reset signs the user out", async () => {
  const { token } = await createSession(db, alice.id);
  await resetPassword(db, admin, alice.id, "new password 1");
  assert.equal(await sessionUser(db, token), undefined);
  assert.equal((await authenticate(db, "alice@example.com", "new password 1")).id, alice.id);
});

test("simultaneous first sign-ups produce one admin", async () => {
  await db.query("TRUNCATE users CASCADE");
  const people = await Promise.all(["x", "y", "z"].map((n) => registerUser(db, { name: n, email: `${n}@example.com`, password })));
  assert.equal(people.filter((person) => person.role === "admin").length, 1);
});

test("row-level security is on for every table", async () => {
  const open = await db.query("SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity");
  assert.deepEqual(open, []);
});

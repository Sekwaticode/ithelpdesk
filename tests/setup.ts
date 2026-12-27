// Gives each test an empty in-memory Postgres with four accounts.
import { readFileSync } from "node:fs";
import { beforeEach } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { lockedTransaction, type Db } from "../src/lib/db.ts";
import { registerUser, setRole, type User } from "../src/lib/users.ts";

export const password = "correct horse";
export const input = { title: "Broken laptop", description: "It won't start", category: "hardware", priority: "medium" };
export let admin: User, agent: User, alice: User, bob: User;

const lite = new PGlite();
await lite.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));

export const db: Db = {
  query: async <T>(sql: string, params?: unknown[]) => (await lite.query<T>(sql, params)).rows,
  transaction: (fn) => lite.transaction(async (tx) => fn(await lockedTransaction(tx))),
};

const register = (name: string) => registerUser(db, { name, email: `${name}@example.com`, password });

beforeEach(async () => {
  await db.query("TRUNCATE users, sessions, login_failures, tickets, entries RESTART IDENTITY CASCADE");
  admin = await register("Admin");
  [agent, alice, bob] = await Promise.all(["Agent", "Alice", "Bob"].map(register));
  await setRole(db, admin, agent.id, "agent");
  agent.role = "agent";
});

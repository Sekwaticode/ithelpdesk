import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Role } from "./constants.ts";
import { type Db, transaction } from "./db.ts";
import { AppError, text } from "./errors.ts";

export type User = { id: number; name: string; email: string; role: Role };

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const SESSION_DAYS = 30;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;
const failures = new Map<string, { count: number; resetAt: number }>();

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await derive(password, salt, 64)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await derive(password, salt, 64), Buffer.from(hash, "hex"));
}

// Compared against when the email is unknown, so both cases take equally long.
const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(128)}`;

function checkPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 10) throw new AppError("Password must be at least 10 characters.");
  if (value.length > 200) throw new AppError("Password must be 200 characters or fewer.");
  return value;
}

const normalizeEmail = (value: unknown) => text(value, "Email", 254).toLowerCase();
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Creates an account. The very first one becomes the admin. */
export async function registerUser(db: Db, input: { name: unknown; email: unknown; password: unknown }): Promise<User> {
  const name = text(input.name, "Name", 80);
  const email = normalizeEmail(input.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Enter a valid email address.");
  const hash = await hashPassword(checkPassword(input.password));

  return transaction(db, () => {
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
      throw new AppError("An account with that email already exists.");
    }
    const role: Role = db.prepare("SELECT 1 FROM users LIMIT 1").get() ? "requester" : "admin";
    const { lastInsertRowid } = db
      .prepare("INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(name, email, hash, role, new Date().toISOString());
    return { id: Number(lastInsertRowid), name, email, role };
  });
}

export async function authenticate(db: Db, emailInput: unknown, password: unknown): Promise<User> {
  const email = normalizeEmail(emailInput);
  const now = Date.now();
  for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key);
  const entry = failures.get(email) ?? { count: 0, resetAt: now + FAILURE_WINDOW_MS };
  if (entry.count >= MAX_FAILURES) throw new AppError("Too many attempts. Try again in 15 minutes.");
  // Counted before the slow hash so parallel guesses cannot slip past the limit.
  entry.count++;
  failures.set(email, entry);

  const row = db.prepare("SELECT id, name, email, role, password_hash FROM users WHERE email = ?").get(email) as
    | (User & { password_hash: string })
    | undefined;
  const candidate = typeof password === "string" ? password.slice(0, 200) : "";
  const matches = await passwordMatches(candidate, row?.password_hash ?? DUMMY_HASH);
  if (!row || !matches) throw new AppError("Incorrect email or password.");
  failures.delete(email);
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

export function createSession(db: Db, userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(new Date().toISOString());
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(sha256(token), userId, expires.toISOString());
  return { token, expires };
}

export function sessionUser(db: Db, token: string): User | undefined {
  return db
    .prepare(`SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
              WHERE s.token_hash = ? AND s.expires_at > ?`)
    .get(sha256(token), new Date().toISOString()) as User | undefined;
}

export function deleteSession(db: Db, token: string) {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token));
}

function requireAdmin(viewer: User) {
  if (viewer.role !== "admin") throw new AppError("Only admins can manage users.");
}

export function listUsers(db: Db, viewer: User): User[] {
  requireAdmin(viewer);
  return db.prepare("SELECT id, name, email, role FROM users ORDER BY name, id").all() as User[];
}

export function listStaff(db: Db): Pick<User, "id" | "name">[] {
  return db.prepare("SELECT id, name FROM users WHERE role <> 'requester' ORDER BY name, id").all() as User[];
}

export function setRole(db: Db, viewer: User, userId: number, role: Role) {
  requireAdmin(viewer);
  transaction(db, () => {
    const target = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as { role: Role } | undefined;
    if (!target) throw new AppError("User not found.");
    const admins = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get() as { n: number };
    if (target.role === "admin" && role !== "admin" && admins.n === 1) {
      throw new AppError("There must be at least one admin.");
    }
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, userId);
    if (role === "requester") {
      // Requesters cannot hold work, so their unfinished tickets go back to the queue.
      db.prepare("UPDATE tickets SET assignee_id = NULL WHERE assignee_id = ? AND status NOT IN ('resolved','closed')")
        .run(userId);
    }
  });
}

/** Sets a new password and signs the user out everywhere. */
export async function resetPassword(db: Db, viewer: User, userId: number, password: unknown) {
  requireAdmin(viewer);
  const hash = await hashPassword(checkPassword(password));
  transaction(db, () => {
    const { changes } = db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, userId);
    if (!changes) throw new AppError("User not found.");
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  });
}

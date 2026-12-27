import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Role } from "./constants.ts";
import type { Db } from "./db.ts";
import { AppError, text } from "./errors.ts";

export type User = { id: number; name: string; email: string; role: Role };

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const SESSION_DAYS = 30;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 15 * 60_000;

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

  return db.transaction(async (tx) => {
    if ((await tx.query("SELECT 1 FROM users WHERE email = $1", [email])).length) {
      throw new AppError("An account with that email already exists.");
    }
    const role: Role = (await tx.query("SELECT 1 FROM users LIMIT 1")).length ? "requester" : "admin";
    const [{ id }] = await tx.query<{ id: number }>(
      "INSERT INTO users (name, email, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [name, email, hash, role, new Date().toISOString()],
    );
    return { id, name, email, role };
  });
}

export async function authenticate(db: Db, emailInput: unknown, password: unknown): Promise<User> {
  const email = normalizeEmail(emailInput);
  const now = Date.now();
  await db.query("DELETE FROM login_failures WHERE reset_at <= $1", [new Date(now).toISOString()]);
  // Counted before the slow hash so parallel guesses cannot slip past the limit.
  const [{ count }] = await db.query<{ count: number }>(
    `INSERT INTO login_failures (email, count, reset_at) VALUES ($1, 1, $2)
     ON CONFLICT (email) DO UPDATE SET count = login_failures.count + 1 RETURNING count`,
    [email, new Date(now + FAILURE_WINDOW_MS).toISOString()],
  );
  if (count > MAX_FAILURES) throw new AppError("Too many attempts. Try again in 15 minutes.");

  const [row] = await db.query<User & { password_hash: string }>(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1", [email],
  );
  const candidate = typeof password === "string" ? password.slice(0, 200) : "";
  const matches = await passwordMatches(candidate, row?.password_hash ?? DUMMY_HASH);
  if (!row || !matches) throw new AppError("Incorrect email or password.");
  await db.query("DELETE FROM login_failures WHERE email = $1", [email]);
  return { id: row.id, name: row.name, email: row.email, role: row.role };
}

export async function createSession(db: Db, userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query("DELETE FROM sessions WHERE expires_at <= $1", [new Date().toISOString()]);
  await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)",
    [sha256(token), userId, expires.toISOString()]);
  return { token, expires };
}

export async function sessionUser(db: Db, token: string): Promise<User | undefined> {
  const [user] = await db.query<User>(
    `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > $2`,
    [sha256(token), new Date().toISOString()],
  );
  return user;
}

export async function deleteSession(db: Db, token: string) {
  await db.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
}

function requireAdmin(viewer: User) {
  if (viewer.role !== "admin") throw new AppError("Only admins can manage users.");
}

export async function listUsers(db: Db, viewer: User): Promise<User[]> {
  requireAdmin(viewer);
  return db.query("SELECT id, name, email, role FROM users ORDER BY name, id");
}

export function listStaff(db: Db): Promise<Pick<User, "id" | "name">[]> {
  return db.query("SELECT id, name FROM users WHERE role <> 'requester' ORDER BY name, id");
}

export async function setRole(db: Db, viewer: User, userId: number, role: Role) {
  requireAdmin(viewer);
  await db.transaction(async (tx) => {
    const [target] = await tx.query<{ role: Role }>("SELECT role FROM users WHERE id = $1", [userId]);
    if (!target) throw new AppError("User not found.");
    const [admins] = await tx.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'");
    if (target.role === "admin" && role !== "admin" && admins.n === 1) {
      throw new AppError("There must be at least one admin.");
    }
    await tx.query("UPDATE users SET role = $1 WHERE id = $2", [role, userId]);
    if (role === "requester") {
      // Requesters cannot hold work, so their unfinished tickets go back to the queue.
      await tx.query(
        "UPDATE tickets SET assignee_id = NULL WHERE assignee_id = $1 AND status NOT IN ('resolved','closed')", [userId],
      );
    }
  });
}

/** Sets a new password and signs the user out everywhere. */
export async function resetPassword(db: Db, viewer: User, userId: number, password: unknown) {
  requireAdmin(viewer);
  const hash = await hashPassword(checkPassword(password));
  await db.transaction(async (tx) => {
    const changed = await tx.query("UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id", [hash, userId]);
    if (!changed.length) throw new AppError("User not found.");
    await tx.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  });
}

import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Settings come from the local stack, never from .env.local, so these tests cannot touch the hosted project.
function localStack() {
  let status: Record<string, string>;
  try {
    status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    throw new Error("The access tests need the local Supabase. Start Docker, then run: npm run db:start");
  }
  if (!["127.0.0.1", "localhost"].includes(new URL(status.API_URL).hostname)) throw new Error("Refusing to test a remote database.");
  return status;
}
export const stack = localStack();
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = createClient(stack.API_URL, stack.SERVICE_ROLE_KEY, options);
export const visitor = createClient(stack.API_URL, stack.ANON_KEY, options);

export type Person = { id: string; db: SupabaseClient };

/** Throws on error so a broken fixture cannot look like a blocked request. */
export async function must<T>(request: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await request;
  if (error || data === null) throw new Error(error?.message ?? "No data");
  return data as NonNullable<T>;
}

/** Creates an account and signs in with it, just as a browser would with the public key. */
export async function person(profile?: { role: "client" | "technician"; company_id: string | null }): Promise<Person> {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const id = data.user.id;
  if (profile) await must(admin.from("profiles").insert({ id, full_name: "Test", ...profile }).select());
  const db = createClient(stack.API_URL, stack.ANON_KEY, options);
  const signedIn = await db.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  return { id, db };
}

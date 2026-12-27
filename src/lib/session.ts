import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getDb } from "./db.ts";
import { createSession, deleteSession, sessionUser } from "./users.ts";

const COOKIE = "helpdesk_session";

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sessionUser(getDb(), token) : undefined;
});

export async function requireUser() {
  return (await currentUser()) ?? redirect("/login");
}

export async function signIn(userId: number) {
  const { token, expires } = await createSession(getDb(), userId);
  const https = (await headers()).get("x-forwarded-proto")?.split(",")[0].trim() === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: https, path: "/", expires });
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await deleteSession(getDb(), token);
  jar.delete(COOKIE);
}

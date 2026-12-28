"use server";

import { redirect } from "next/navigation";
import { HOME, ROLES, oneOf, type Role } from "@/lib/constants";
import { DEMO_EMAILS, demoPassword, signInSchema } from "@/lib/sign-in";
import { userClient } from "@/lib/supabase/server";

export type FormState = { error?: string };

async function signIn(email: string, password: string): Promise<FormState> {
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials") return { error: "Incorrect email or password." };
    if (error.status === 429) return { error: "Too many attempts. Wait a few minutes and try again." };
    console.error("Sign-in failed:", error.message);
    return { error: "We couldn’t sign you in just now. Please try again." };
  }
  const { data: profile } = await supabase
    .from("profiles").select("role").eq("id", data.user.id).maybeSingle<{ role: Role }>();
  if (!profile) {
    await supabase.auth.signOut();
    return { error: "This account isn’t set up yet. Contact support." };
  }
  // Straight to the right page: going through "/" would show a blank screen on the way.
  redirect(HOME[profile.role]);
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const input = signInSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  // The same message as a wrong password, so the form says nothing about which accounts exist.
  return input.success ? signIn(input.data.email, input.data.password) : { error: "Incorrect email or password." };
}

export async function demoSignInAction(_: FormState, form: FormData): Promise<FormState> {
  const role = oneOf(ROLES, form.get("role"));
  const password = demoPassword(process.env);
  return role && password ? signIn(DEMO_EMAILS[role], password) : { error: "The demo is switched off." };
}

export async function signOutAction() {
  await (await userClient()).auth.signOut({ scope: "local" });
  redirect("/login");
}

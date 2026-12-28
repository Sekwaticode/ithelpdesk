import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { HOME, type Role } from "./constants";
import { userClient } from "./supabase/server";

export type Profile = { id: string; full_name: string; role: Role; company: { name: string } | null };

/** The signed-in person, or null. Auth checks the token; the role comes from our own table, never from the token. */
export const currentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await userClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("profiles").select("id, full_name, role, company:companies(name)").eq("id", user.id)
    .maybeSingle().overrideTypes<Profile, { merge: false }>();
  if (error) throw new Error(`Could not load the profile: ${error.message}`);
  return data;
});

/** Call at the top of every page and action that needs a role. A layout check alone would not cover either. */
export async function requireRole(role: Role): Promise<Profile> {
  const profile = await currentProfile();
  if (!profile) redirect("/login");
  if (profile.role !== role) notFound();
  return profile;
}

export async function requireProfile(): Promise<Profile> {
  return (await currentProfile()) ?? redirect("/login");
}

export async function redirectIfSignedIn() {
  const profile = await currentProfile();
  if (profile) redirect(HOME[profile.role]);
}

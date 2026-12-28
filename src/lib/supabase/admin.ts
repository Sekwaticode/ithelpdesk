import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publicEnv } from "@/lib/env";

/**
 * A client that skips Row Level Security. Use it only for work no signed-in person may do. Today that is one job: saving
 * the AI's triage, which the client whose ticket started it must not be able to write or read.
 */
export function adminClient() {
  const key = z.string().min(1, "SUPABASE_SERVICE_ROLE_KEY is not set").parse(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return createClient(publicEnv().url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

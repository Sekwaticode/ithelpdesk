import { z } from "zod";

/** Safe to expose. Named one by one because Next.js only inlines NEXT_PUBLIC_ variables written out in full. */
export function publicEnv() {
  return z
    .object({ url: z.url(), anonKey: z.string().min(1) })
    .parse({ url: process.env.NEXT_PUBLIC_SUPABASE_URL, anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY });
}

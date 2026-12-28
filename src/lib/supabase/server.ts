import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/** A client that acts as the signed-in user, so Row Level Security applies to everything it does. */
export async function userClient() {
  const jar = await cookies();
  const { url, anonKey } = publicEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(updates) {
        try {
          for (const { name, value, options } of updates) jar.set(name, value, options);
        } catch {
          // Pages may not set cookies while rendering. src/proxy.ts has already refreshed the session by then.
        }
      },
    },
  });
}

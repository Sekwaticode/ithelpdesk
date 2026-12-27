import "server-only";
import { cookies } from "next/headers";
import { oneOf } from "./constants.ts";

/** The theme picked with the dock button; undefined follows the system. */
export async function savedTheme() {
  return oneOf(["light", "dark"], (await cookies()).get("theme")?.value);
}

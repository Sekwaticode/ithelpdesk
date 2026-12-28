import "server-only";
import { cookies } from "next/headers";
import { oneOf } from "./constants.ts";

/** The theme picked with the dock button or in Settings. Light until someone picks another; "system" follows the device. */
export async function savedTheme() {
  return oneOf(["light", "dark", "system"], (await cookies()).get("theme")?.value) ?? "light";
}

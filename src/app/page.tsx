import { redirect } from "next/navigation";
import { HOME } from "@/lib/constants";
import { requireProfile } from "@/lib/session";

/** Sends each role to its own home page. */
export default async function Home() {
  redirect(HOME[(await requireProfile()).role]);
}

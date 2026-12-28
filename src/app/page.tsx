import { redirect } from "next/navigation";
import { HOME } from "@/lib/constants";
import { requireProfile } from "@/lib/session";

export default async function Home() {
  await requireProfile();
  redirect(HOME);
}

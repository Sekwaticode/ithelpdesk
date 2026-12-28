import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { requireProfile } from "@/lib/session";

/** The frame around every signed-in page. Each page checks the role it needs itself. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  return <Shell profile={await requireProfile()}>{children}</Shell>;
}

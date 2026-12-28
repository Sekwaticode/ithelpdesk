import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import { requireRole } from "@/lib/session";

export default async function TechnicianLayout({ children }: { children: ReactNode }) {
  return <Shell profile={await requireRole("technician")}>{children}</Shell>;
}

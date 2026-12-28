import type { Metadata } from "next";
import { ReportForm } from "@/components/ticket-forms";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Report a problem" };

export default async function ReportPage() {
  await requireRole("client");
  return <ReportForm />;
}

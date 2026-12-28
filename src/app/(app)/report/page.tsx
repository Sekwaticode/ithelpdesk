import type { Metadata } from "next";
import { ReportForm } from "@/components/ticket-forms";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Report a problem" };

// Seconds a host should allow: AI triage carries on for up to 30 after the client has their answer.
export const maxDuration = 60;

export default async function ReportPage() {
  await requireRole("client");
  return <ReportForm />;
}

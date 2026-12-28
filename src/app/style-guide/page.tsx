import type { Metadata } from "next";
import CorbelDashboard from "@/components/ui/corbel-sales-dashboard";
import { requireRole } from "@/lib/session";
import { savedTheme } from "@/lib/theme";

export const metadata: Metadata = { title: "Style guide" };

/** The Corbel dashboard with its own sample data: the visual reference for the app. */
export default async function StyleGuidePage() {
  await requireRole("technician");
  const theme = await savedTheme();
  return <CorbelDashboard palette="mono" theme={theme === "system" ? undefined : theme} />;
}

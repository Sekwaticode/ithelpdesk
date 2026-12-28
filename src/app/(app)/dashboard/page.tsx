import type { Metadata } from "next";
import { Dashboard, type Scope } from "@/components/dashboard";
import { PageHead } from "@/components/page-head";
import { requireProfile } from "@/lib/session";
import { clock, figures } from "@/lib/stats";
import { TIME_ZONE, statTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Dashboard" };

/** The first page after signing in. A client's figures cover their own company only: the database returns nothing else. */
export default async function DashboardPage() {
  const viewer = await requireProfile();
  const rows = await statTickets();
  const now = Date.now();
  const scope = (id: string, label: string, tickets = rows): Scope => ({ id, label, figures: figures(tickets, now, TIME_ZONE) });
  const scopes = viewer.role === "client"
    ? [scope("all", "Whole company"), scope("mine", "Reported by me", rows.filter((row) => row.created_by === viewer.id))]
    : [scope("all", "Overview"), scope("clients", "From clients", rows.filter((row) => row.source === "client")), scope("alerts", "Alerts", rows.filter((row) => row.source === "alert"))];
  const { year, month } = clock(TIME_ZONE)(now);
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: TIME_ZONE }).format(now);
  return (
    <>
      <PageHead title="Dashboard" />
      <Dashboard role={viewer.role} scopes={scopes} year={year} month={month} today={today} timeZone={TIME_ZONE} />
    </>
  );
}

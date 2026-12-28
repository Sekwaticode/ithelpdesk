import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MonthChart } from "@/components/charts";
import { PageHead } from "@/components/page-head";
import { Avatar, StatusBadge, Time } from "@/components/ticket-ui";
import { requireRole } from "@/lib/session";
import { clock, duration, figures } from "@/lib/stats";
import { TIME_ZONE, companies, companyTickets, people, statTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  await requireRole("technician");
  const { id } = await params;
  const company = (await companies()).find((item) => item.id === id);
  if (!company) notFound();
  const [everyone, rows, tickets] = await Promise.all([people(), statTickets(), companyTickets(id, 12)]);
  const now = Date.now();
  const { year, month } = clock(TIME_ZONE)(now);
  const stats = figures(rows.filter((row) => row.company_id === id), now, TIME_ZONE);
  const staff = everyone.filter((person) => person.company_id === id);
  const tiles = [
    { label: "Open tickets", value: stats.open, note: `${stats.urgent} urgent` },
    { label: "Reported", value: stats.last30.reported, note: "Last 30 days" },
    { label: "First reply", value: duration(stats.last30.firstReply), note: "Average, last 30 days" },
    { label: "Time to fix", value: duration(stats.last30.timeToFix), note: "Average, last 30 days" },
  ];
  return (
    <>
      <p className="mb-2"><Link href="/customers">All customers</Link></p>
      <PageHead title={company.name}><Link className="button secondary" href={`/queue?company=${id}`}>Open queue</Link></PageHead>
      <section className="tiles" aria-label="Key figures">
        {tiles.map(({ label, value, note }) => <article key={label} className="tile"><h2 className="tile-label">{label}</h2><p className="figure">{value}</p><p className="tile-note">{note}</p></article>)}
      </section>
      <div className="bento">
        <section className="pane span-8" aria-label="Tickets by month"><MonthChart thisYear={stats.thisYear} lastYear={stats.lastYear} year={year} month={month} /></section>
        <section className="pane span-4" aria-label="People">
          <header className="card-head"><h2>People</h2></header>
          <ul className="rows">{staff.map((person) => <li key={person.id}><Avatar name={person.full_name} /><strong>{person.full_name}</strong></li>)}</ul>
        </section>
        <section className="pane span-12" aria-label="Latest tickets">
          <header className="card-head"><h2>Latest tickets</h2></header>
          {tickets.length === 0 ? <p className="hint">No tickets yet.</p> : (
            <ul className="rows">
              {tickets.map((ticket) => <li key={ticket.id}><Link href={`/queue/${ticket.reference}`}>{ticket.title}</Link><StatusBadge status={ticket.status} /><Time at={ticket.updated_at} /></li>)}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

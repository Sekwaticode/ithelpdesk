import type { Metadata } from "next";
import { CustomerTable } from "@/components/customer-table";
import { PageHead } from "@/components/page-head";
import { requireRole } from "@/lib/session";
import { duration, figures } from "@/lib/stats";
import { TIME_ZONE, companies, people, statTickets } from "@/lib/tickets";
import { ago } from "@/lib/time";

export const metadata: Metadata = { title: "Customers" };

/** Technicians only. A client has no business knowing who else we look after. */
export default async function CustomersPage() {
  await requireRole("technician");
  const [everyCompany, everyone, rows] = await Promise.all([companies(), people(), statTickets()]);
  const now = Date.now();
  const customers = everyCompany.map(({ id, name }) => {
    const theirs = rows.filter((row) => row.company_id === id);
    const { open, urgent, last30 } = figures(theirs, now, TIME_ZONE);
    const latest = theirs.reduce((newest, { updated_at }) => Math.max(newest, Date.parse(updated_at)), 0);
    return {
      id, name, open, urgent, recent: last30.reported, reply: duration(last30.firstReply),
      people: everyone.filter((person) => person.company_id === id).length, last: latest ? ago(new Date(latest).toISOString()) : "Never",
    };
  }).sort((a, b) => b.urgent - a.urgent || b.open - a.open || a.name.localeCompare(b.name));
  const sum = (key: "people" | "open" | "recent") => customers.reduce((total, customer) => total + customer[key], 0);
  const tiles = [
    { label: "Customers", value: customers.length, note: `${sum("people")} people` },
    { label: "With open tickets", value: customers.filter(({ open }) => open > 0).length, note: `${sum("open")} tickets open` },
    { label: "Reported, last 30 days", value: sum("recent"), note: "Across every customer" },
    { label: "All clear", value: customers.filter(({ open }) => !open).length, note: "Nothing open" },
  ];
  return (
    <>
      <PageHead title="Customers" />
      <section className="tiles" aria-label="Key figures">
        {tiles.map(({ label, value, note }) => <article key={label} className="tile"><h2 className="tile-label">{label}</h2><p className="figure">{value}</p><p className="tile-note">{note}</p></article>)}
      </section>
      <CustomerTable customers={customers} />
    </>
  );
}

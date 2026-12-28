import type { Metadata } from "next";
import Link from "next/link";
import { Options, PriorityTag, StatusBadge, Time } from "@/components/ticket-ui";
import { LABELS, PRIORITIES, STATUSES } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { queueFilters } from "@/lib/ticket-input";
import { QUEUE_LIMIT, companies, queueTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Queue" };

export default async function QueuePage({ searchParams }: PageProps<"/queue">) {
  await requireRole("technician");
  const filters = queueFilters(await searchParams);
  const [{ tickets, total }, everyCompany] = await Promise.all([queueTickets(filters), companies()]);
  const filtered = filters.status !== "open" || filters.priority || filters.company;
  return (
    <>
      <header className="page-head">
        <h1>Queue</h1><span className="hint">{total} {total === 1 ? "ticket" : "tickets"}</span>
      </header>
      <form className="filters" key={JSON.stringify(filters)}>
        <select name="status" defaultValue={filters.status} aria-label="Status">
          <option value="open">All open</option><Options values={STATUSES} /><option value="all">All tickets</option>
        </select>
        <select name="priority" defaultValue={filters.priority ?? ""} aria-label="Priority">
          <option value="">Any priority</option><Options values={PRIORITIES.toReversed()} />
        </select>
        <select name="company" defaultValue={filters.company ?? ""} aria-label="Company">
          <option value="">Every company</option>
          {everyCompany.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select>
        <button className="button secondary">Apply</button>
        {filtered && <Link href="/queue">Clear</Link>}
      </form>
      {total > QUEUE_LIMIT && <p className="hint">Showing the first {QUEUE_LIMIT}. Use the filters to see the rest.</p>}
      {tickets.length === 0 ? (
        <p className="empty">{filtered ? "No tickets match these filters." : "All clear. There are no open tickets."}</p>
      ) : (
        <ul className="queue">
          {tickets.map((ticket) => (
            <li key={ticket.id} className={ticket.source === "alert" ? "alert" : undefined}>
              <div className="what">
                <Link href={`/queue/${ticket.reference}`}>{ticket.title}</Link>
                <span className="hint">{ticket.reference} · {ticket.company.name}</span>
              </div>
              <span className="tags">
                {ticket.source === "alert" && <span className="badge">Monitoring alert</span>}
                {ticket.suggested && <span className={`suggested priority-${ticket.suggested}`}>AI suggests {LABELS[ticket.suggested].toLowerCase()}</span>}
              </span>
              <PriorityTag priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
              <Time at={ticket.created_at} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

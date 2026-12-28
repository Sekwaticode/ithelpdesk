import type { Metadata } from "next";
import { PriorityTag, StatusBadge } from "@/components/ticket-ui";
import { requireRole } from "@/lib/session";
import { visibleTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Queue" };

export default async function QueuePage() {
  await requireRole("technician");
  const tickets = await visibleTickets();
  return (
    <>
      <header className="page-head"><h1>Queue</h1></header>
      {tickets.length === 0 ? <p className="empty">No tickets yet.</p> : (
        <ul className="people">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <span className="hint">{ticket.reference}</span>
              <div className="what"><strong>{ticket.title}</strong><span className="hint">{ticket.company.name}</span></div>
              <StatusBadge status={ticket.status} /><PriorityTag priority={ticket.priority} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Time } from "@/components/ticket-ui";
import { CLIENT_STATUS } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { clientTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "My tickets" };

export default async function ClientTicketsPage() {
  await requireRole("client");
  const tickets = await clientTickets();
  return (
    <>
      <header className="page-head">
        <h1>My tickets</h1>
        <Link href="/report" className="button"><Plus size={16} aria-hidden="true" />Report a problem</Link>
      </header>
      {tickets.length === 0 ? <p className="empty">Nothing here yet. If something isn’t working, let us know.</p> : (
        <ul className="queue mine">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <div className="what">
                <Link href={`/tickets/${ticket.reference}`}>{ticket.title}</Link><span className="hint">{ticket.reference}</span>
              </div>
              <span className={`status status-${ticket.status}`}>{CLIENT_STATUS[ticket.status]}</span>
              <Time at={ticket.updated_at} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

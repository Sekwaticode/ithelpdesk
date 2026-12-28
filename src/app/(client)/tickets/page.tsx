import type { Metadata } from "next";
import { CLIENT_STATUS } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { visibleTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "My tickets" };

export default async function ClientTicketsPage() {
  await requireRole("client");
  const tickets = await visibleTickets();
  return (
    <>
      <header className="page-head"><h1>My tickets</h1></header>
      {tickets.length === 0 ? <p className="empty">You have no tickets yet.</p> : (
        <ul className="people">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <span className="hint">{ticket.reference}</span><strong>{ticket.title}</strong>
              <span>{CLIENT_STATUS[ticket.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

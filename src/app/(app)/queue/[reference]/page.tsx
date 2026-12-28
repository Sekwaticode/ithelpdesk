import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { technicianReplyAction } from "@/app/ticket-actions";
import { Conversation } from "@/components/conversation";
import { History } from "@/components/history";
import { DetailsForm, ReplyForm } from "@/components/ticket-forms";
import { TriagePanel } from "@/components/triage-panel";
import { requireRole } from "@/lib/session";
import { ticketByReference, ticketEvents, ticketMessages, ticketTriage } from "@/lib/tickets";

// Seconds a host should allow: running triage from this page can take up to 30.
export const maxDuration = 60;

export async function generateMetadata({ params }: PageProps<"/queue/[reference]">): Promise<Metadata> {
  return { title: (await params).reference };
}

export default async function TechnicianTicketPage({ params }: PageProps<"/queue/[reference]">) {
  const viewer = await requireRole("technician");
  const ticket = await ticketByReference((await params).reference);
  if (!ticket) notFound();
  const [messages, triage, events] = await Promise.all([
    ticketMessages(ticket.id), ticketTriage(ticket.id), ticketEvents(ticket.id),
  ]);
  return (
    <>
      <header className="page-head">
        <div><span className="hint">{ticket.reference} · {ticket.company.name}</span><h1>{ticket.title}</h1></div>
      </header>
      <div className="ticket wide">
        <section aria-label="Conversation">
          <Conversation ticket={ticket} messages={messages} viewer={viewer} />
          <ReplyForm label="Write your own reply" secondary action={technicianReplyAction.bind(null, ticket.id)} />
          <Link href="/queue">Back to the queue</Link>
        </section>
        <div className="side">
          <TriagePanel ticket={ticket} triage={triage} events={events} />
          <section className="details" aria-label="Ticket details">
            <DetailsForm ticketId={ticket.id} status={ticket.status} priority={ticket.priority} category={ticket.category} />
          </section>
          <History events={events} />
        </div>
      </div>
    </>
  );
}

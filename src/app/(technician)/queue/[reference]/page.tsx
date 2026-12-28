import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { technicianReplyAction } from "@/app/ticket-actions";
import { Conversation } from "@/components/conversation";
import { ReplyForm, StatusForm } from "@/components/ticket-forms";
import { PriorityTag } from "@/components/ticket-ui";
import { LABELS } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { ticketByReference, ticketMessages } from "@/lib/tickets";

export async function generateMetadata({ params }: PageProps<"/queue/[reference]">): Promise<Metadata> {
  return { title: (await params).reference };
}

export default async function TechnicianTicketPage({ params }: PageProps<"/queue/[reference]">) {
  const viewer = await requireRole("technician");
  const ticket = await ticketByReference((await params).reference);
  if (!ticket) notFound();
  const messages = await ticketMessages(ticket.id);
  return (
    <>
      <header className="page-head">
        <div><span className="hint">{ticket.reference} · {ticket.company.name}</span><h1>{ticket.title}</h1></div>
      </header>
      <div className="ticket">
        <section aria-label="Conversation">
          <Conversation ticket={ticket} messages={messages} viewer={viewer} />
          <ReplyForm action={technicianReplyAction.bind(null, ticket.id)} />
          <Link href="/queue">Back to the queue</Link>
        </section>
        <aside className="details" aria-label="Ticket details">
          <dl>
            <dt>Priority</dt><dd><PriorityTag priority={ticket.priority} /></dd>
            <dt>Category</dt><dd>{LABELS[ticket.category]}</dd>
          </dl>
          <StatusForm ticketId={ticket.id} status={ticket.status} />
        </aside>
      </div>
    </>
  );
}

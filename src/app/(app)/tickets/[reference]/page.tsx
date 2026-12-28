import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clientReplyAction } from "@/app/ticket-actions";
import { Conversation } from "@/components/conversation";
import { ReplyForm } from "@/components/ticket-forms";
import { StatusSteps } from "@/components/ticket-ui";
import { requireRole } from "@/lib/session";
import { ticketByReference, ticketMessages } from "@/lib/tickets";

export const metadata: Metadata = { title: "Ticket" };

export default async function ClientTicketPage({ params }: PageProps<"/tickets/[reference]">) {
  const viewer = await requireRole("client");
  const ticket = await ticketByReference((await params).reference);
  if (!ticket) notFound();
  const messages = await ticketMessages(ticket.id);
  return (
    <div className="conversation">
      <Link href="/tickets">Back to my tickets</Link>
      <header><span className="hint">{ticket.reference}</span><h1>{ticket.title}</h1></header>
      <StatusSteps status={ticket.status} />
      <Conversation ticket={ticket} messages={messages} viewer={viewer} />
      <ReplyForm action={clientReplyAction.bind(null, ticket.id)} />
    </div>
  );
}

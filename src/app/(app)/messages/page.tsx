import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clientReplyAction, technicianReplyAction } from "@/app/ticket-actions";
import { Composer } from "@/components/composer";
import { PageHead } from "@/components/page-head";
import { Avatar, PriorityTag, StatusBadge, Time } from "@/components/ticket-ui";
import { CLIENT_STATUS, LABELS, TICKETS, oneOf } from "@/lib/constants";
import { requireProfile, type Profile } from "@/lib/session";
import {
  THREAD_FILTERS, companyTickets, threads, ticketByReference, ticketEvents, ticketMessages, ticketTriage, waitsFor, type ThreadFilter, type Ticket,
} from "@/lib/tickets";

export const metadata: Metadata = { title: "Messages" };

const FILTERS: Record<ThreadFilter, string> = { all: "All", waiting: "Needs a reply", done: "Fixed" };
const QUICK = {
  client: ["It’s working again, thank you.", "It’s still happening.", "Yes, now is a good time."],
  technician: ["Thanks, we’re looking into it.", "Could you tell me when it started?", "Is it working for you now?"],
};
const address = (show: ThreadFilter, reference?: string) => `/messages?${new URLSearchParams({ ...(show !== "all" && { show }), ...(reference && { ticket: reference }) })}`;

/** Three panes: conversations, the one being read, and what it is about. On a phone they come one at a time. */
export default async function MessagesPage({ searchParams }: PageProps<"/messages">) {
  const viewer = await requireProfile();
  const params = await searchParams;
  const show = oneOf(THREAD_FILTERS, params.show) ?? "all";
  const asked = typeof params.ticket === "string" ? params.ticket : undefined;
  const list = await threads(viewer.role, show);
  const reference = asked ?? list[0]?.reference;
  const ticket = reference ? await ticketByReference(reference) : null;
  if (asked && !ticket) notFound();
  return (
    <>
      <PageHead title="Messages">
        <nav className="tabs" aria-label="Which conversations">
          {THREAD_FILTERS.map((filter) => <Link key={filter} href={address(filter)} aria-current={filter === show ? "page" : undefined} className="chip">{FILTERS[filter]}</Link>)}
        </nav>
      </PageHead>
      <div className="inbox" data-reading={asked ? "" : undefined}>
        <section className="pane threads" aria-label="Conversations">
          {list.length === 0 && <p className="hint p-3">{show === "waiting" ? "Nobody is waiting for you." : "No conversations here."}</p>}
          <ul>
            {list.map((thread) => {
              const [last] = thread.messages;
              const name = viewer.role === "technician" ? thread.author?.full_name ?? "Monitoring alert" : thread.title;
              return (
                <li key={thread.id}>
                  <Link href={address(show, thread.reference)} aria-current={thread.reference === reference ? "true" : undefined} scroll={false}>
                    <Avatar name={viewer.role === "technician" ? name : thread.author?.full_name ?? "Alert"} />
                    <span className="what"><strong>{name}</strong><span className="hint">{last?.author_id === viewer.id && "You: "}{last?.body ?? thread.title}</span></span>
                    {waitsFor(viewer.role, thread) ? <span className="needs"><span className="sr-only">Needs a reply</span></span> : <Time at={thread.updated_at} />}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
        {ticket ? <Conversation key={ticket.id} viewer={viewer} ticket={ticket} back={address(show)} /> : <p className="empty reading">Conversations with {viewer.role === "client" ? "the support team" : "clients"} appear here.</p>}
      </div>
    </>
  );
}

async function Conversation({ viewer, ticket, back }: { viewer: Profile; ticket: Ticket; back: string }) {
  const technician = viewer.role === "technician";
  const [messages, latest, triage, events] = await Promise.all([
    ticketMessages(ticket.id), companyTickets(ticket.company_id, 6), technician ? ticketTriage(ticket.id) : null, technician ? ticketEvents(ticket.id) : [],
  ]);
  const undecided = triage && !events.some(({ event_type }) => event_type === "draft_approved" || event_type === "draft_discarded");
  const opener = ticket.author?.full_name ?? "Monitoring alert";
  const others = latest.filter(({ id }) => id !== ticket.id).slice(0, 5);
  const page = `${TICKETS[viewer.role]}/${ticket.reference}`;
  const reply = technician ? technicianReplyAction : clientReplyAction;
  // Technicians are on one side of the conversation and clients on the other, whoever is looking.
  const ours = (message: (typeof messages)[number]) => (technician ? message.author?.role === "technician" : Boolean(message.author));
  return (
    <>
      <section className="pane reading" aria-label={`Conversation about ${ticket.title}`}>
        <header>
          <Link href={back} className="back">Back</Link><Avatar name={opener} />
          <div className="what"><h2>{ticket.title}</h2><span className="hint">{ticket.reference} · {opener}</span></div>
        </header>
        <div className="bubbles" tabIndex={0} role="region" aria-label="Messages">
          <ol>
            <li className={technician ? "" : "ours"}><p>{ticket.description}</p><small>{opener} · <Time at={ticket.created_at} /></small></li>
            {messages.map((message) => (
              <li key={message.id} className={ours(message) ? "ours" : ""}><p>{message.body}</p><small>{message.author_id === viewer.id ? "You" : message.author?.full_name ?? "Support team"} · <Time at={message.created_at} /></small></li>
            ))}
          </ol>
        </div>
        {undecided && <p className="caution">An AI draft is waiting for your approval. <Link href={page}>Review it on the ticket</Link></p>}
        <Composer action={reply.bind(null, ticket.id)} quick={QUICK[viewer.role]} />
      </section>
      <aside className="pane about" aria-label="About this conversation">
        <Avatar name={technician ? ticket.company.name : "Support team"} />
        <h2>{technician ? <Link href={`/customers/${ticket.company_id}`}>{ticket.company.name}</Link> : "Support team"}</h2>
        <dl>
          <dt>Status</dt><dd>{technician ? <StatusBadge status={ticket.status} /> : <span className={`status status-${ticket.status}`}>{CLIENT_STATUS[ticket.status]}</span>}</dd>
          {technician && <><dt>Priority</dt><dd><PriorityTag priority={ticket.priority} /></dd><dt>Category</dt><dd>{LABELS[ticket.category]}</dd></>}
          <dt>Reported</dt><dd><Time at={ticket.created_at} /></dd>
        </dl>
        <Link href={page} className="button secondary">Open ticket</Link>
        {others.length > 0 && (
          <div className="others"><h3>{technician ? "Their other tickets" : "Your company’s other tickets"}</h3>
            <ul>{others.map((other) => <li key={other.id}><Link href={address("all", other.reference)}>{other.title}</Link></li>)}</ul>
          </div>
        )}
      </aside>
    </>
  );
}

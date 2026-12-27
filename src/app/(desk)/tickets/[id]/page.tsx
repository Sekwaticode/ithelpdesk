import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { commentAction, updateTicketAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar, Options, PriorityTag, StatusBadge } from "@/components/ticket-ui";
import { CATEGORIES, LABELS, PRIORITIES, STATUSES } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { getEntries, getTicket, isActive, isOverdue, isStaff } from "@/lib/tickets";
import { ago, due } from "@/lib/time";
import { listStaff } from "@/lib/users";

export async function generateMetadata({ params }: PageProps<"/tickets/[id]">): Promise<Metadata> {
  return { title: `Ticket #${(await params).id}` };
}

export default async function TicketPage({ params }: PageProps<"/tickets/[id]">) {
  const user = await requireUser();
  const db = getDb();
  const ticket = await getTicket(db, user, Number((await params).id));
  if (!ticket) notFound();
  const entries = await getEntries(db, user, ticket.id);
  const staff = isStaff(user);
  const assignees = staff ? await listStaff(db) : [];
  const closed = ticket.status === "closed";

  return (
    <>
      <header className="page-head">
        <div>
          <span className="hint">#{ticket.id} · opened by {ticket.requester_name} {ago(ticket.created_at)}</span>
          <h1>{ticket.title}</h1>
        </div>
      </header>
      <div className="ticket">
        <section aria-label="Conversation">
          <article className="post">
            <header><Avatar name={ticket.requester_name} /><strong>{ticket.requester_name}</strong> <span className="hint">{ago(ticket.created_at)}</span></header>
            <p>{ticket.description}</p>
          </article>
          {entries.map((entry) =>
            entry.kind === "event" ? (
              <p key={entry.id} className="event">{entry.author_name} {entry.body} · {ago(entry.created_at)}</p>
            ) : (
              <article key={entry.id} className={`post ${entry.kind}`}>
                <header>
                  <Avatar name={entry.author_name} />
                  <strong>{entry.author_name}</strong> <span className="hint">{ago(entry.created_at)}</span>
                  {entry.kind === "note" && <span className="badge">Internal note</span>}
                </header>
                <p>{entry.body}</p>
              </article>
            ),
          )}
          {closed && !staff ? (
            <p className="event">This ticket is closed. Open a new one if you still need help.</p>
          ) : (
            <ActionForm action={commentAction.bind(null, ticket.id)} submit={closed ? "Add note" : "Send"} className="stack" resetOnSuccess>
              <label>{closed ? "Internal note" : "Reply"}<textarea name="body" rows={4} maxLength={10000} required /></label>
              {closed ? (
                <input type="hidden" name="internal" value="on" />
              ) : (
                staff && <label className="check"><input type="checkbox" name="internal" /> Internal note, hidden from the requester</label>
              )}
            </ActionForm>
          )}
        </section>
        <aside className="details" aria-label="Ticket details">
          <div className="facts">
            <StatusBadge status={ticket.status} />
            {isActive(ticket) && <span className={isOverdue(ticket) ? "due late" : "due"}>{due(ticket.due_at)}</span>}
          </div>
          {staff ? (
            <ActionForm
              // Remounts with fresh values when someone changes the ticket.
              key={[ticket.status, ticket.priority, ticket.category, ticket.assignee_id].join()}
              action={updateTicketAction.bind(null, ticket.id)}
              submit="Save changes"
              className="stack"
            >
              <label>Status<select name="status" defaultValue={ticket.status}><Options values={STATUSES} /></select></label>
              <label>Assignee<select name="assignee" defaultValue={ticket.assignee_id ?? ""}>
                <option value="">Unassigned</option>
                {assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select></label>
              <label>Priority<select name="priority" defaultValue={ticket.priority}><Options values={PRIORITIES} /></select></label>
              <label>Category<select name="category" defaultValue={ticket.category}><Options values={CATEGORIES} /></select></label>
            </ActionForm>
          ) : (
            <dl>
              <dt>Assigned to</dt><dd>{ticket.assignee_name ?? "Not yet assigned"}</dd>
              <dt>Priority</dt><dd><PriorityTag priority={ticket.priority} /></dd>
              <dt>Category</dt><dd>{LABELS[ticket.category]}</dd>
            </dl>
          )}
        </aside>
      </div>
    </>
  );
}

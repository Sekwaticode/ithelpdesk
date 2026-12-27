import Link from "next/link";
import { Options, PriorityTag, StatusBadge } from "@/components/ui";
import { CATEGORIES, LABELS, PRIORITIES, VIEWS, oneOf } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { isActive, isOverdue, isStaff, listTickets } from "@/lib/tickets";
import { ago, due } from "@/lib/time";

export default async function QueuePage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const params = await searchParams;
  const view = oneOf(VIEWS, params.view) ?? "active";
  const q = typeof params.q === "string" ? params.q : "";
  const priority = oneOf(PRIORITIES, params.priority);
  const category = oneOf(CATEGORIES, params.category);
  const { tickets, total, page, pages } = listTickets(getDb(), user, {
    view, q, priority, category, page: Number(params.page) || 1,
  });
  const filtered = Boolean(q || priority || category);
  const pageHref = (target: number) => {
    const next = new URLSearchParams({ view, page: String(target) });
    if (q) next.set("q", q);
    if (priority) next.set("priority", priority);
    if (category) next.set("category", category);
    return `/?${next}`;
  };

  return (
    <>
      <header className="page-head">
        <h1>{isStaff(user) ? LABELS[view] : view === "all" ? "All my tickets" : "My active tickets"}</h1>
        <span className="hint">{total} {total === 1 ? "ticket" : "tickets"}</span>
      </header>
      <form className="filters" role="search" key={pageHref(1)}>
        <input type="hidden" name="view" value={view} />
        <input name="q" type="search" defaultValue={q} placeholder="Search by text, name or number" aria-label="Search tickets" />
        <select name="priority" defaultValue={priority ?? ""} aria-label="Priority">
          <option value="">Any priority</option><Options values={PRIORITIES} />
        </select>
        <select name="category" defaultValue={category ?? ""} aria-label="Category">
          <option value="">Any category</option><Options values={CATEGORIES} />
        </select>
        <button className="button secondary">Apply</button>
        {filtered && <Link href={`/?view=${view}`}>Clear</Link>}
      </form>
      {tickets.length === 0 ? (
        <div className="empty">
          <p>{filtered ? "No tickets match these filters." : "Nothing here right now."}</p>
          {!filtered && <Link href="/tickets/new">Report a problem</Link>}
        </div>
      ) : (
        <ul className="queue">
          {tickets.map((ticket) => (
            <li key={ticket.id} className={`edge-${ticket.priority}`}>
              <div className="what">
                <Link href={`/tickets/${ticket.id}`}>{ticket.title}</Link>
                <span className="hint">
                  #{ticket.id} · {ticket.requester_name} · {LABELS[ticket.category]} · updated {ago(ticket.updated_at)}
                </span>
              </div>
              <PriorityTag priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
              <span className={ticket.assignee_name ? "" : "hint"}>{ticket.assignee_name ?? "Unassigned"}</span>
              <span className={isOverdue(ticket) ? "due late" : "due"}>{isActive(ticket) ? due(ticket.due_at) : "Done"}</span>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 && <Link href={pageHref(page - 1)}>Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link href={pageHref(page + 1)}>Next</Link>}
        </nav>
      )}
    </>
  );
}

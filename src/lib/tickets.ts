import {
  CATEGORIES, LABELS, PRIORITIES, SLA_HOURS, STATUSES, oneOf,
  type Category, type Priority, type Status, type View,
} from "./constants.ts";
import { type Db, transaction } from "./db.ts";
import { AppError, text } from "./errors.ts";
import type { User } from "./users.ts";

export type Ticket = {
  id: number; title: string; description: string;
  category: Category; priority: Priority; status: Status;
  requester_id: number; assignee_id: number | null;
  requester_name: string; assignee_name: string | null;
  created_at: string; updated_at: string; due_at: string;
};
export type Entry = {
  id: number; kind: "reply" | "note" | "event"; body: string;
  author_id: number; author_name: string; created_at: string;
};
export type Filters = { view: View; q?: string; priority?: Priority; category?: Category; page?: number };

export const PAGE_SIZE = 25;
const ACTIVE = "t.status NOT IN ('resolved','closed')";
const SELECT = `SELECT t.*, r.name AS requester_name, a.name AS assignee_name
  FROM tickets t JOIN users r ON r.id = t.requester_id LEFT JOIN users a ON a.id = t.assignee_id`;

export const isStaff = (viewer: User) => viewer.role !== "requester";
export const isActive = (ticket: Pick<Ticket, "status">) => ticket.status !== "resolved" && ticket.status !== "closed";
export const isOverdue = (ticket: Pick<Ticket, "status" | "due_at">) =>
  isActive(ticket) && ticket.due_at < new Date().toISOString();

const dueAt = (createdAt: string, priority: Priority) =>
  new Date(Date.parse(createdAt) + SLA_HOURS[priority] * 3_600_000).toISOString();

function choice<T extends string>(options: readonly T[], value: unknown, label: string): T {
  const result = oneOf(options, value);
  if (!result) throw new AppError(`Choose a valid ${label}.`);
  return result;
}

function addEntry(db: Db, ticketId: number, authorId: number, kind: Entry["kind"], body: string, now: string) {
  db.prepare("INSERT INTO entries (ticket_id, author_id, kind, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(ticketId, authorId, kind, body, now);
}

export function createTicket(
  db: Db, viewer: User,
  input: { title: unknown; description: unknown; category: unknown; priority: unknown },
  now = new Date().toISOString(),
): number {
  const title = text(input.title, "Title", 140);
  const description = text(input.description, "Description", 10_000);
  const category = choice(CATEGORIES, input.category, "category");
  const priority = choice(PRIORITIES, input.priority, "priority");
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO tickets (title, description, category, priority, requester_id, created_at, updated_at, due_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(title, description, category, priority, viewer.id, now, now, dueAt(now, priority));
  return Number(lastInsertRowid);
}

/** Returns undefined both for missing tickets and for ones the viewer may not see. */
export function getTicket(db: Db, viewer: User, id: number): Ticket | undefined {
  if (!Number.isSafeInteger(id)) return undefined;
  const ticket = db.prepare(`${SELECT} WHERE t.id = ?`).get(id) as Ticket | undefined;
  return ticket && (isStaff(viewer) || ticket.requester_id === viewer.id) ? ticket : undefined;
}

function requireTicket(db: Db, viewer: User, id: number): Ticket {
  const ticket = getTicket(db, viewer, id);
  if (!ticket) throw new AppError("Ticket not found.");
  return ticket;
}

export function getEntries(db: Db, viewer: User, ticketId: number): Entry[] {
  requireTicket(db, viewer, ticketId);
  return db
    .prepare(`SELECT e.id, e.kind, e.body, e.author_id, u.name AS author_name, e.created_at
              FROM entries e JOIN users u ON u.id = e.author_id
              WHERE e.ticket_id = ? ${isStaff(viewer) ? "" : "AND e.kind <> 'note'"} ORDER BY e.id`)
    .all(ticketId) as Entry[];
}

export function listTickets(db: Db, viewer: User, filters: Filters) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  const add = (sql: string, ...values: (string | number)[]) => {
    where.push(sql);
    params.push(...values);
  };
  if (!isStaff(viewer)) add("t.requester_id = ?", viewer.id);
  if (filters.view !== "all") add(ACTIVE);
  if (filters.view === "mine") add("t.assignee_id = ?", viewer.id);
  if (filters.view === "unassigned") add("t.assignee_id IS NULL");
  if (filters.view === "overdue") add("t.due_at < ?", new Date().toISOString());
  if (filters.priority) add("t.priority = ?", filters.priority);
  if (filters.category) add("t.category = ?", filters.category);
  const q = filters.q?.trim().slice(0, 200);
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    add(
      `(t.title LIKE ? ESCAPE '\\' OR t.description LIKE ? ESCAPE '\\' OR r.name LIKE ? ESCAPE '\\' OR CAST(t.id AS TEXT) = ?)`,
      like, like, like, q.replace(/^#/, ""),
    );
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM tickets t JOIN users r ON r.id = t.requester_id ${clause}`)
    .get(...params) as { total: number };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(filters.page || 1)), pages);
  const order = filters.view === "all" ? "t.updated_at DESC, t.id DESC" : "t.due_at, t.id";
  const tickets = db
    .prepare(`${SELECT} ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...params, PAGE_SIZE, (page - 1) * PAGE_SIZE) as Ticket[];
  return { tickets, total, page, pages };
}

export function countViews(db: Db, viewer: User): Record<View, number> {
  const scope = isStaff(viewer) ? "" : "WHERE t.requester_id = ?";
  return db
    .prepare(`SELECT COUNT(*) AS "all",
        COUNT(*) FILTER (WHERE ${ACTIVE}) AS active,
        COUNT(*) FILTER (WHERE ${ACTIVE} AND t.assignee_id = ?) AS mine,
        COUNT(*) FILTER (WHERE ${ACTIVE} AND t.assignee_id IS NULL) AS unassigned,
        COUNT(*) FILTER (WHERE ${ACTIVE} AND t.due_at < ?) AS overdue
      FROM tickets t ${scope}`)
    .get(viewer.id, new Date().toISOString(), ...(scope ? [viewer.id] : [])) as Record<View, number>;
}

export function updateTicket(
  db: Db, viewer: User, id: number,
  input: { status: unknown; priority: unknown; category: unknown; assigneeId: number | null },
) {
  if (!isStaff(viewer)) throw new AppError("Only support staff can update tickets.");
  const status = choice(STATUSES, input.status, "status");
  const priority = choice(PRIORITIES, input.priority, "priority");
  const category = choice(CATEGORIES, input.category, "category");

  transaction(db, () => {
    const ticket = requireTicket(db, viewer, id);
    const changes: string[] = [];
    if (status !== ticket.status) changes.push(`changed status from ${LABELS[ticket.status]} to ${LABELS[status]}`);
    if (priority !== ticket.priority) changes.push(`changed priority from ${LABELS[ticket.priority]} to ${LABELS[priority]}`);
    if (category !== ticket.category) changes.push(`changed category from ${LABELS[ticket.category]} to ${LABELS[category]}`);
    if (input.assigneeId !== ticket.assignee_id) {
      if (input.assigneeId === null) {
        changes.push("removed the assignee");
      } else {
        const assignee = db.prepare("SELECT name FROM users WHERE id = ? AND role <> 'requester'").get(input.assigneeId) as
          | { name: string }
          | undefined;
        if (!assignee) throw new AppError("Choose a valid assignee.");
        changes.push(`assigned this to ${assignee.name}`);
      }
    }
    if (!changes.length) return;
    const now = new Date().toISOString();
    db.prepare(`UPDATE tickets SET status = ?, priority = ?, category = ?, assignee_id = ?, due_at = ?, updated_at = ?
                WHERE id = ?`)
      .run(status, priority, category, input.assigneeId, dueAt(ticket.created_at, priority), now, id);
    for (const change of changes) addEntry(db, id, viewer.id, "event", change, now);
  });
}

export function addComment(db: Db, viewer: User, id: number, input: { body: unknown; internal: boolean }) {
  const body = text(input.body, "Message", 10_000);
  if (input.internal && !isStaff(viewer)) throw new AppError("Only support staff can add internal notes.");
  transaction(db, () => {
    const ticket = requireTicket(db, viewer, id);
    if (ticket.status === "closed" && !input.internal) {
      throw new AppError("This ticket is closed. Open a new ticket if you still need help.");
    }
    const now = new Date().toISOString();
    addEntry(db, id, viewer.id, input.internal ? "note" : "reply", body, now);
    // A requester's reply puts a waiting or resolved ticket back in the queue.
    const reopen =
      !input.internal && viewer.id === ticket.requester_id && (ticket.status === "waiting" || ticket.status === "resolved");
    db.prepare("UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?").run(reopen ? "open" : ticket.status, now, id);
    if (reopen) addEntry(db, id, viewer.id, "event", "reopened this by replying", now);
  });
}

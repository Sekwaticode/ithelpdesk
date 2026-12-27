import {
  CATEGORIES, LABELS, PRIORITIES, SLA_HOURS, STATUSES, oneOf,
  type Category, type Priority, type Status, type View,
} from "./constants.ts";
import type { Db } from "./db.ts";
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

async function addEntry(db: Db, ticketId: number, authorId: number, kind: Entry["kind"], body: string, now: string) {
  await db.query("INSERT INTO entries (ticket_id, author_id, kind, body, created_at) VALUES ($1, $2, $3, $4, $5)",
    [ticketId, authorId, kind, body, now]);
}

export async function createTicket(
  db: Db, viewer: User,
  input: { title: unknown; description: unknown; category: unknown; priority: unknown },
  now = new Date().toISOString(),
): Promise<number> {
  const title = text(input.title, "Title", 140);
  const description = text(input.description, "Description", 10_000);
  const category = choice(CATEGORIES, input.category, "category");
  const priority = choice(PRIORITIES, input.priority, "priority");
  const [{ id }] = await db.query<{ id: number }>(
    `INSERT INTO tickets (title, description, category, priority, requester_id, created_at, updated_at, due_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [title, description, category, priority, viewer.id, now, now, dueAt(now, priority)],
  );
  return id;
}

/** Ids are Postgres integers; a larger number would be a database error rather than "not found". */
const isId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2_147_483_647;

/** Returns undefined both for missing tickets and for ones the viewer may not see. */
export async function getTicket(db: Db, viewer: User, id: number): Promise<Ticket | undefined> {
  if (!isId(id)) return undefined;
  const [ticket] = await db.query<Ticket>(`${SELECT} WHERE t.id = $1`, [id]);
  return ticket && (isStaff(viewer) || ticket.requester_id === viewer.id) ? ticket : undefined;
}

async function requireTicket(db: Db, viewer: User, id: number): Promise<Ticket> {
  const ticket = await getTicket(db, viewer, id);
  if (!ticket) throw new AppError("Ticket not found.");
  return ticket;
}

export async function getEntries(db: Db, viewer: User, ticketId: number): Promise<Entry[]> {
  await requireTicket(db, viewer, ticketId);
  return db.query(
    `SELECT e.id, e.kind, e.body, e.author_id, u.name AS author_name, e.created_at
     FROM entries e JOIN users u ON u.id = e.author_id
     WHERE e.ticket_id = $1 ${isStaff(viewer) ? "" : "AND e.kind <> 'note'"} ORDER BY e.id`,
    [ticketId],
  );
}

export async function listTickets(db: Db, viewer: User, filters: Filters) {
  const where: string[] = [];
  const params: (string | number)[] = [];
  /** Adds a value and returns its placeholder. */
  const param = (value: string | number) => `$${params.push(value)}`;
  if (!isStaff(viewer)) where.push(`t.requester_id = ${param(viewer.id)}`);
  if (filters.view !== "all") where.push(ACTIVE);
  if (filters.view === "mine") where.push(`t.assignee_id = ${param(viewer.id)}`);
  if (filters.view === "unassigned") where.push("t.assignee_id IS NULL");
  if (filters.view === "overdue") where.push(`t.due_at < ${param(new Date().toISOString())}`);
  if (filters.priority) where.push(`t.priority = ${param(filters.priority)}`);
  if (filters.category) where.push(`t.category = ${param(filters.category)}`);
  const q = filters.q?.replaceAll("\0", "").trim().slice(0, 200);
  if (q) {
    const like = param(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    const number = param(q.replace(/^#/, ""));
    where.push(`(t.title ILIKE ${like} OR t.description ILIKE ${like} OR r.name ILIKE ${like} OR t.id::text = ${number})`);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [{ total }] = await db.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM tickets t JOIN users r ON r.id = t.requester_id ${clause}`, params,
  );
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(filters.page || 1)), pages);
  const order = filters.view === "all" ? "t.updated_at DESC, t.id DESC" : "t.due_at, t.id";
  const tickets = await db.query<Ticket>(
    `${SELECT} ${clause} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, params,
  );
  return { tickets, total, page, pages };
}

export async function countViews(db: Db, viewer: User): Promise<Record<View, number>> {
  const [counts] = await db.query<Record<View, number>>(
    `SELECT COUNT(*)::int AS "all",
       COUNT(*) FILTER (WHERE ${ACTIVE})::int AS active,
       COUNT(*) FILTER (WHERE ${ACTIVE} AND t.assignee_id = $1)::int AS mine,
       COUNT(*) FILTER (WHERE ${ACTIVE} AND t.assignee_id IS NULL)::int AS unassigned,
       COUNT(*) FILTER (WHERE ${ACTIVE} AND t.due_at < $2)::int AS overdue
     FROM tickets t ${isStaff(viewer) ? "" : "WHERE t.requester_id = $1"}`,
    [viewer.id, new Date().toISOString()],
  );
  return counts;
}

export async function updateTicket(
  db: Db, viewer: User, id: number,
  input: { status: unknown; priority: unknown; category: unknown; assigneeId: number | null },
) {
  if (!isStaff(viewer)) throw new AppError("Only support staff can update tickets.");
  const status = choice(STATUSES, input.status, "status");
  const priority = choice(PRIORITIES, input.priority, "priority");
  const category = choice(CATEGORIES, input.category, "category");

  await db.transaction(async (tx) => {
    const ticket = await requireTicket(tx, viewer, id);
    const changes: string[] = [];
    if (status !== ticket.status) changes.push(`changed status from ${LABELS[ticket.status]} to ${LABELS[status]}`);
    if (priority !== ticket.priority) changes.push(`changed priority from ${LABELS[ticket.priority]} to ${LABELS[priority]}`);
    if (category !== ticket.category) changes.push(`changed category from ${LABELS[ticket.category]} to ${LABELS[category]}`);
    if (input.assigneeId !== ticket.assignee_id) {
      if (input.assigneeId === null) {
        changes.push("removed the assignee");
      } else {
        const [assignee] = isId(input.assigneeId)
          ? await tx.query<{ name: string }>("SELECT name FROM users WHERE id = $1 AND role <> 'requester'", [input.assigneeId])
          : [];
        if (!assignee) throw new AppError("Choose a valid assignee.");
        changes.push(`assigned this to ${assignee.name}`);
      }
    }
    if (!changes.length) return;
    const now = new Date().toISOString();
    await tx.query(
      `UPDATE tickets SET status = $1, priority = $2, category = $3, assignee_id = $4, due_at = $5, updated_at = $6
       WHERE id = $7`,
      [status, priority, category, input.assigneeId, dueAt(ticket.created_at, priority), now, id],
    );
    for (const change of changes) await addEntry(tx, id, viewer.id, "event", change, now);
  });
}

export async function addComment(db: Db, viewer: User, id: number, input: { body: unknown; internal: boolean }) {
  const body = text(input.body, "Message", 10_000);
  if (input.internal && !isStaff(viewer)) throw new AppError("Only support staff can add internal notes.");
  await db.transaction(async (tx) => {
    const ticket = await requireTicket(tx, viewer, id);
    if (ticket.status === "closed" && !input.internal) {
      throw new AppError("This ticket is closed. Open a new ticket if you still need help.");
    }
    const now = new Date().toISOString();
    await addEntry(tx, id, viewer.id, input.internal ? "note" : "reply", body, now);
    // A requester's reply puts a waiting or resolved ticket back in the queue.
    const reopen =
      !input.internal && viewer.id === ticket.requester_id && (ticket.status === "waiting" || ticket.status === "resolved");
    await tx.query("UPDATE tickets SET status = $1, updated_at = $2 WHERE id = $3", [reopen ? "open" : ticket.status, now, id]);
    if (reopen) await addEntry(tx, id, viewer.id, "event", "reopened this by replying", now);
  });
}

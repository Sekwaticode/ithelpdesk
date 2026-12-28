import "server-only";
import { cache } from "react";
import { TICKETS, type Category, type Priority, type Role, type Status } from "./constants";
import type { Profile } from "./session";
import { prepare, type StatTicket } from "./stats";
import { userClient } from "./supabase/server";
import { referenceSchema, type QueueFilters } from "./ticket-input";
import type { Triage } from "./triage/schema";

// Nothing here filters by the viewer's company, on purpose: every query runs as the signed-in person, and the database
// returns only the rows they may see.

export type ClientTicket = { id: string; reference: string; title: string; status: Status; updated_at: string };
export type QueueTicket = {
  id: string; reference: string; title: string; status: Status; priority: Priority; source: "client" | "alert";
  created_at: string; company: { name: string };
  /** The AI's priority, while its draft waits for a decision and differs from the ticket's own. */
  suggested: Priority | null;
};
export type Ticket = Omit<QueueTicket, "suggested"> & {
  company_id: string; description: string; category: Category; created_by: string | null; author: { full_name: string } | null;
  updated_at: string; resolved_at: string | null;
};
export type Message = {
  id: string; body: string; created_at: string; author_id: string;
  /** Null when the viewer may not see the author's profile. */
  author: { full_name: string; role: "client" | "technician" } | null;
};

export type SavedTriage = Triage & { mode: "live" | "sample"; created_at: string };
export type TicketEvent = {
  id: string; event_type: string; details: { from?: string; to?: string; edited?: boolean }; created_at: string;
  actor: { full_name: string } | null;
};

export const QUEUE_LIMIT = 200;

function loaded<T>({ data, error }: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (error || data === null) throw new Error(`Could not load ${what}: ${error?.message ?? "no data"}`);
  return data as NonNullable<T>;
}

export const CLIENT_LIMIT = 100;

/** Open tickets first, then the most recently fixed. */
export async function clientTickets() {
  return loaded(await (await userClient())
    .from("tickets").select("id, reference, title, status, updated_at")
    .order("resolved_at", { ascending: false, nullsFirst: true }).order("updated_at", { ascending: false })
    .limit(CLIENT_LIMIT).overrideTypes<ClientTicket[], { merge: false }>(), "tickets");
}

/** Most pressing first, then oldest. */
export async function queueTickets({ status, priority, company }: QueueFilters) {
  let query = (await userClient())
    .from("tickets").select(`id, reference, title, status, priority, source, created_at, company:companies(name),
      triage:ticket_triage(priority), decisions:ticket_events(event_type)`, { count: "exact" })
    .in("decisions.event_type", ["draft_approved", "draft_discarded"]);
  if (status === "open") query = query.neq("status", "resolved");
  else if (status !== "all") query = query.eq("status", status);
  if (priority) query = query.eq("priority", priority);
  if (company) query = query.eq("company_id", company);
  const result = await query
    .order("priority", { ascending: false }).order("created_at").limit(QUEUE_LIMIT)
    .overrideTypes<(Omit<QueueTicket, "suggested"> & { triage: { priority: Priority }[]; decisions: unknown[] })[], { merge: false }>();
  const tickets = loaded(result, "the queue").map(({ triage, decisions, ...ticket }): QueueTicket => {
    const suggested = decisions.length ? undefined : triage[0]?.priority;
    return { ...ticket, suggested: suggested && suggested !== ticket.priority ? suggested : null };
  });
  return { tickets, total: result.count ?? 0 };
}

export async function companies() {
  return loaded(await (await userClient())
    .from("companies").select("id, name").order("name")
    .overrideTypes<{ id: string; name: string }[], { merge: false }>(), "companies");
}

/** Null both for tickets that do not exist and for ones the viewer may not see. */
export const ticketByReference = cache(async (reference: string): Promise<Ticket | null> => {
  if (!referenceSchema.safeParse(reference).success) return null;
  const { data, error } = await (await userClient())
    .from("tickets")
    .select(`id, reference, title, description, category, priority, status, source, company_id, created_by, created_at, updated_at,
      resolved_at, company:companies(name), author:profiles!created_by(full_name)`)
    .eq("reference", reference).maybeSingle().overrideTypes<Ticket, { merge: false }>();
  if (error) throw new Error(`Could not load the ticket: ${error.message}`);
  return data;
});

export async function ticketMessages(ticketId: string) {
  return loaded(await (await userClient())
    .from("messages").select("id, body, created_at, author_id, author:profiles(full_name, role)")
    .eq("ticket_id", ticketId).order("created_at").order("id")
    .overrideTypes<Message[], { merge: false }>(), "messages");
}

/** Technicians only: for anyone else the database returns nothing. */
export async function ticketTriage(ticketId: string): Promise<SavedTriage | null> {
  const { data, error } = await (await userClient())
    .from("ticket_triage")
    .select("category, priority, summary, suggested_fix, draft_reply, confidence, needs_human_reason, mode, created_at")
    .eq("ticket_id", ticketId).maybeSingle().overrideTypes<SavedTriage, { merge: false }>();
  if (error) throw new Error(`Could not load the triage: ${error.message}`);
  return data;
}

/** The audit log, newest first. Technicians only, like the triage. */
export async function ticketEvents(ticketId: string) {
  return loaded(await (await userClient())
    .from("ticket_events").select("id, event_type, details, created_at, actor:profiles(full_name)")
    .eq("ticket_id", ticketId).order("created_at", { ascending: false }).order("id")
    .overrideTypes<TicketEvent[], { merge: false }>(), "the history");
}

/** Dates and times on charts use this zone, because the server cannot know the reader's. */
export const TIME_ZONE = process.env.TIME_ZONE || "UTC";

const PAGE = 1000; // The most rows Supabase returns at once.

/** Every ticket needed to compare this year with last year: all open ones, and those fixed in the last two years. */
export const statTickets = cache(async () => {
  const db = await userClient();
  const since = new Date(Math.min(Date.UTC(new Date().getUTCFullYear() - 1, 0, 0), Date.now() - 730 * 86_400_000)).toISOString();
  type Found = Omit<StatTicket, "replied_at"> & { messages: { created_at: string; author: { role: Role } | null }[] };
  const found: Found[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = loaded(await db
      .from("tickets").select(`created_at, resolved_at, updated_at, status, priority, category, source, company_id, created_by,
        messages(created_at, author:profiles(role))`)
      .or(`resolved_at.is.null,resolved_at.gte.${since}`)
      .order("id").order("created_at", { referencedTable: "messages" }).range(from, from + PAGE - 1)
      .overrideTypes<Found[], { merge: false }>(), "ticket figures");
    found.push(...page);
    if (page.length < PAGE) break;
  }
  return prepare(found.map(({ messages, ...ticket }) => ({ ...ticket, replied_at: messages.find(fromSupport)?.created_at ?? null })), TIME_ZONE);
});

/** Clients may not read technicians' profiles, so for them a message from support has no author. */
export const fromSupport = ({ author }: { author: { role: Role } | null }) => !author || author.role === "technician";

export const openCount = cache(async () => {
  const { count, error } = await (await userClient()).from("tickets").select("id", { count: "exact", head: true }).neq("status", "resolved");
  if (error) throw new Error(`Could not count tickets: ${error.message}`);
  return count ?? 0;
});

export type Person = { id: string; full_name: string; role: Role; company_id: string | null };

/** Everyone the viewer may see: colleagues for a client, everyone for a technician. */
export const people = cache(async () => loaded(await (await userClient())
  .from("profiles").select("id, full_name, role, company_id").order("full_name")
  .overrideTypes<Person[], { merge: false }>(), "people"));

/** The viewer first, then the people they work with. */
export async function team(viewer: Profile) {
  const others = (await people()).filter(({ id, role }) => role === viewer.role && id !== viewer.id);
  return [{ id: viewer.id, full_name: viewer.full_name }, ...others];
}

export type Thread = {
  id: string; reference: string; title: string; description: string; status: Status; updated_at: string; source: "client" | "alert";
  company: { name: string }; author: { full_name: string } | null;
  /** Only the latest one. */
  messages: { body: string; author_id: string; author: { role: Role } | null }[];
};
export const THREAD_FILTERS = ["all", "waiting", "done"] as const;
export type ThreadFilter = (typeof THREAD_FILTERS)[number];

/** Whether the next move is the viewer's. */
export const waitsFor = (role: Role, { status, messages: [last] }: Thread) =>
  role === "client" ? status === "waiting_on_client" : status !== "resolved" && !(last && fromSupport(last));

/** The latest conversations. */
export async function threads(role: Role, filter: ThreadFilter) {
  let query = (await userClient())
    .from("tickets").select(`id, reference, title, description, status, updated_at, source, company:companies(name),
      author:profiles!created_by(full_name), messages(body, author_id, author:profiles(role))`);
  if (filter === "done") query = query.eq("status", "resolved");
  if (filter === "waiting") query = role === "client" ? query.eq("status", "waiting_on_client") : query.neq("status", "resolved");
  const found = loaded(await query
    .order("updated_at", { ascending: false }).limit(QUEUE_LIMIT)
    .order("created_at", { referencedTable: "messages", ascending: false }).limit(1, { referencedTable: "messages" })
    .overrideTypes<Thread[], { merge: false }>(), "conversations");
  return (filter === "waiting" ? found.filter((thread) => waitsFor(role, thread)) : found).slice(0, 60);
}

export type CompanyTicket = Pick<Ticket, "id" | "reference" | "title" | "status" | "updated_at">;

/** A company's latest tickets. For a client this can only ever be their own company. */
export async function companyTickets(companyId: string, limit: number) {
  return loaded(await (await userClient())
    .from("tickets").select("id, reference, title, status, updated_at").eq("company_id", companyId)
    .order("updated_at", { ascending: false }).limit(limit)
    .overrideTypes<CompanyTicket[], { merge: false }>(), "the company's tickets");
}

export type Card = Pick<Ticket, "id" | "reference" | "title" | "status" | "priority" | "category" | "source" | "created_at"> & {
  company: { name: string }; messages: { count: number }[];
};
export const DONE_LIMIT = 8;

/** The workspace board: every open ticket, most pressing first, and the latest fixed ones. */
export async function boardCards(company?: string) {
  const db = await userClient();
  const cards = () => {
    const query = db.from("tickets").select("id, reference, title, status, priority, category, source, created_at, company:companies(name), messages(count)");
    return company ? query.eq("company_id", company) : query;
  };
  const [open, done] = await Promise.all([
    cards().neq("status", "resolved").order("priority", { ascending: false }).order("created_at").limit(QUEUE_LIMIT).overrideTypes<Card[], { merge: false }>(),
    cards().eq("status", "resolved").order("resolved_at", { ascending: false }).limit(DONE_LIMIT).overrideTypes<Card[], { merge: false }>(),
  ]);
  return [...loaded(open, "the board"), ...loaded(done, "the board")];
}

export type Notice = { id: string; kind: "ticket" | "message" | "fixed" | "problem"; text: string; href: string; at: string };

/** What happened lately that the viewer did not do themselves, newest first. */
export async function notices(viewer: Profile): Promise<Notice[]> {
  const db = await userClient();
  const link = (reference: string) => `${TICKETS[viewer.role]}/${reference}`;
  type Said = { id: string; created_at: string; author: { full_name: string } | null; ticket: { reference: string } };
  type Opened = { id: string; reference: string; created_at: string; source: string; company: { name: string } };
  const newest = { ascending: false };
  const WHAT = "notifications";
  let found: Notice[];
  if (viewer.role === "client") {
    const [said, fixed] = await Promise.all([
      db.from("messages").select("id, created_at, author:profiles(full_name), ticket:tickets(reference)").is("author", null)
        .order("created_at", newest).limit(8).overrideTypes<Said[], { merge: false }>(),
      db.from("tickets").select("id, reference, resolved_at").eq("status", "resolved").order("resolved_at", newest).limit(8)
        .overrideTypes<{ id: string; reference: string; resolved_at: string }[], { merge: false }>(),
    ]);
    found = [
      ...loaded(said, WHAT).map(({ id, created_at, ticket }): Notice => ({
        id, kind: "message", at: created_at, text: `Support replied on ${ticket.reference}`, href: link(ticket.reference),
      })),
      ...loaded(fixed, WHAT).map(({ id, reference, resolved_at }): Notice => ({
        id: `${id}-fixed`, kind: "fixed", at: resolved_at, text: `${reference} is fixed`, href: link(reference),
      })),
    ];
  } else {
    const [opened, said, failed] = await Promise.all([
      db.from("tickets").select("id, reference, created_at, source, company:companies(name)").order("created_at", newest).limit(8)
        .overrideTypes<Opened[], { merge: false }>(),
      db.from("messages").select("id, created_at, author:profiles!inner(full_name), ticket:tickets(reference)").eq("author.role", "client")
        .order("created_at", newest).limit(8).overrideTypes<Said[], { merge: false }>(),
      db.from("ticket_events").select("id, created_at, ticket:tickets(reference)").eq("event_type", "triage_failed")
        .order("created_at", newest).limit(8).overrideTypes<Omit<Said, "author">[], { merge: false }>(),
    ]);
    found = [
      ...loaded(opened, WHAT).map(({ id, reference, created_at, source, company }): Notice => ({
        id, kind: "ticket", at: created_at, href: link(reference),
        text: source === "alert" ? `Monitoring alert ${reference} at ${company.name}` : `New ticket ${reference} from ${company.name}`,
      })),
      ...loaded(said, WHAT).map(({ id, created_at, author, ticket }): Notice => ({
        id, kind: "message", at: created_at, text: `${author?.full_name} replied on ${ticket.reference}`, href: link(ticket.reference),
      })),
      ...loaded(failed, WHAT).map(({ id, created_at, ticket }): Notice => ({
        id, kind: "problem", at: created_at, text: `AI triage failed on ${ticket.reference}`, href: link(ticket.reference),
      })),
    ];
  }
  return found.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 7);
}

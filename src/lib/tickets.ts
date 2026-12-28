import "server-only";
import { cache } from "react";
import type { Category, Priority, Status } from "./constants";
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
  description: string; category: Category; created_by: string | null; author: { full_name: string } | null;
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

/** Open tickets first, then the most recently fixed. */
export async function clientTickets() {
  return loaded(await (await userClient())
    .from("tickets").select("id, reference, title, status, updated_at")
    .order("resolved_at", { ascending: false, nullsFirst: true }).order("updated_at", { ascending: false })
    .overrideTypes<ClientTicket[], { merge: false }>(), "tickets");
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
    .select(`id, reference, title, description, category, priority, status, source, created_by, created_at, updated_at,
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

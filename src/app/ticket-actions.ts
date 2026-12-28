"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import type { Category, Priority, Role } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { approvalSchema, detailsSchema, replySchema, reportSchema, statusSchema, ticketIdSchema, toTicket } from "@/lib/ticket-input";
import { triageTicket } from "@/lib/triage/run";

// Actions are public web addresses, whatever page shows their button, so each one checks the role and its input itself.
// They act as the signed-in person, which means the database checks the same things again.

export type ReportState = {
  reference?: string; error?: string; errors?: { problem?: string; affects?: string }; problem?: string; affects?: string;
};
export type ReplyState = { error?: string; ok?: string; body?: string };
export type ActionState = { error?: string; ok?: string };
export type ApprovalState = { error?: string; reply?: string; priority?: Priority; category?: Category };

/** Postgres: unique violation. Someone, or a second click, already approved or discarded this draft. */
const ALREADY_DECIDED = "23505";
const TRY_AGAIN = "That didn’t go through. Please try again.";
const typed = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

export async function reportAction(_: ReportState, form: FormData): Promise<ReportState> {
  await requireRole("client");
  const answers = { problem: typed(form.get("problem")), affects: typed(form.get("affects")) };
  const input = reportSchema.safeParse(answers);
  if (!input.success) {
    const message = (field: string) => input.error.issues.find((issue) => issue.path[0] === field)?.message;
    return { ...answers, errors: { problem: message("problem"), affects: message("affects") } };
  }
  const { data, error } = await (await userClient()).from("tickets").insert(toTicket(input.data)).select("id, reference").single();
  if (error?.code === "PT429") {
    return { ...answers, error: "You’ve sent a lot of requests in the last hour. Please wait a little, or add to a ticket you already have open." };
  }
  if (error) {
    console.error("Creating a ticket failed:", error.message);
    return { ...answers, error: TRY_AGAIN };
  }
  // The ticket is saved. Triage runs once the client has their answer, so it can neither delay nor lose the ticket.
  after(() => triageTicket(data.id));
  return { reference: data.reference };
}

async function reply(role: Role, ticketId: string, form: FormData): Promise<ReplyState> {
  await requireRole(role);
  const answer = typed(form.get("body"));
  const id = ticketIdSchema.safeParse(ticketId);
  const body = replySchema.safeParse(answer);
  if (!id.success) return { error: TRY_AGAIN, body: answer };
  if (!body.success) return { error: body.error.issues[0].message, body: answer };
  const { error } = await (await userClient()).from("messages").insert({ ticket_id: id.data, body: body.data });
  if (error) {
    console.error("Sending a message failed:", error.message);
    return { error: TRY_AGAIN, body: answer };
  }
  refresh();
  return { ok: "Message sent." };
}

export async function clientReplyAction(ticketId: string, _: ReplyState, form: FormData) {
  return reply("client", ticketId, form);
}

export async function technicianReplyAction(ticketId: string, _: ReplyState, form: FormData) {
  return reply("technician", ticketId, form);
}

export async function updateDetailsAction(ticketId: string, _: ActionState, form: FormData): Promise<ActionState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  const details = detailsSchema.safeParse(Object.fromEntries(form));
  if (!id.success || !details.success) return { error: "Choose from the lists." };
  const { data, error } = await (await userClient()).from("tickets").update(details.data).eq("id", id.data).select("id");
  if (error || !data.length) {
    console.error("Updating a ticket failed:", error?.message ?? "no such ticket");
    return { error: TRY_AGAIN };
  }
  refresh();
  return { ok: "Changes saved." };
}

/** Moves a card on the workspace board. */
export async function moveTicketAction(ticketId: string, to: string): Promise<ActionState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  const status = statusSchema.safeParse(to);
  if (!id.success || !status.success) return { error: TRY_AGAIN };
  const { data, error } = await (await userClient()).from("tickets").update({ status: status.data }).eq("id", id.data).select("id");
  if (error || !data.length) {
    console.error("Moving a ticket failed:", error?.message ?? "no such ticket");
    return { error: TRY_AGAIN };
  }
  refresh();
  return {};
}

/** The only way AI-written text reaches a client: a technician sends it, edited or not, under their own name. */
export async function approveDraftAction(ticketId: string, _: ApprovalState, form: FormData): Promise<ApprovalState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  const input = approvalSchema.safeParse(Object.fromEntries(form));
  if (!id.success || !input.success) {
    const { priority, category } = approvalSchema.partial().omit({ reply: true }).safeParse(Object.fromEntries(form)).data ?? {};
    return { error: "Please check the reply. It can’t be empty or over 5,000 characters.", reply: typed(form.get("reply")), priority, category };
  }
  const { reply, priority, category } = input.data;
  const { error } = await (await userClient())
    .rpc("approve_draft", { ticket: id.data, reply, new_priority: priority, new_category: category });
  if (error && error.code !== ALREADY_DECIDED) {
    console.error("Approving a draft failed:", error.message);
    return { error: TRY_AGAIN, ...input.data };
  }
  refresh();
  return {};
}

export async function discardDraftAction(ticketId: string): Promise<ActionState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  if (!id.success) return { error: TRY_AGAIN };
  const { error } = await (await userClient()).rpc("discard_draft", { ticket: id.data });
  if (error && error.code !== ALREADY_DECIDED) {
    console.error("Discarding a draft failed:", error.message);
    return { error: TRY_AGAIN };
  }
  refresh();
  return {};
}

export async function runTriageAction(ticketId: string): Promise<ActionState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  if (!id.success) return { error: TRY_AGAIN };
  // The database checks the role again and counts the request before anything reaches the AI.
  const { error } = await (await userClient()).rpc("request_triage", { ticket: id.data });
  if (error?.code === "PT429") return { error: "You’ve run triage a lot in the last hour. Please try again later." };
  if (error?.code === "PT409") return { error: "Triage is already running. Give it a moment, then refresh." };
  if (error && error.code !== "P0002") {
    console.error("Requesting triage failed:", error.message);
    return { error: TRY_AGAIN };
  }
  const done = Boolean(error) || await triageTicket(id.data);
  refresh();
  return done ? {} : { error: "AI triage is still unavailable. You can reply without it." };
}

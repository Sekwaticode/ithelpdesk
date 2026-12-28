"use server";

import { refresh } from "next/cache";
import type { Role } from "@/lib/constants";
import { requireRole } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { replySchema, reportSchema, statusSchema, ticketIdSchema, toTicket } from "@/lib/ticket-input";

// Actions are public web addresses, whatever page shows their button, so each one checks the role and its input itself.
// They act as the signed-in person, which means the database checks the same things again.

export type ReportState = {
  reference?: string; error?: string; errors?: { problem?: string; affects?: string }; problem?: string; affects?: string;
};
export type ReplyState = { error?: string; ok?: string; body?: string };
export type StatusState = { error?: string; ok?: string };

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
  const { data, error } = await (await userClient()).from("tickets").insert(toTicket(input.data)).select("reference").single();
  if (error?.code === "PT429") {
    return { ...answers, error: "You’ve sent a lot of requests in the last hour. Please wait a little, or add to a ticket you already have open." };
  }
  if (error) {
    console.error("Creating a ticket failed:", error.message);
    return { ...answers, error: TRY_AGAIN };
  }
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

export async function changeStatusAction(ticketId: string, _: StatusState, form: FormData): Promise<StatusState> {
  await requireRole("technician");
  const id = ticketIdSchema.safeParse(ticketId);
  const status = statusSchema.safeParse(form.get("status"));
  if (!id.success || !status.success) return { error: "Choose a status from the list." };
  const { data, error } = await (await userClient()).from("tickets").update({ status: status.data }).eq("id", id.data).select("id");
  if (error || !data.length) {
    console.error("Changing a status failed:", error?.message ?? "no such ticket");
    return { error: TRY_AGAIN };
  }
  refresh();
  return { ok: "Status saved." };
}

import type { Metadata } from "next";
import { createTicketAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Options } from "@/components/ticket-ui";
import { CATEGORIES, PRIORITIES } from "@/lib/constants";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "New ticket" };

export default async function NewTicketPage() {
  await requireUser();
  return (
    <>
      <header className="page-head"><h1>New ticket</h1></header>
      <ActionForm action={createTicketAction} submit="Submit ticket" className="stack narrow">
        <label>What’s wrong?<input name="title" maxLength={140} placeholder="Laptop won’t connect to Wi-Fi" required /></label>
        <label>
          Details
          <textarea name="description" rows={7} maxLength={10000} required />
          <span className="hint">Include any error message, the device you’re using, and when it started.</span>
        </label>
        <div className="pair">
          <label>Category<select name="category" defaultValue="" required>
            <option value="" disabled>Choose one</option><Options values={CATEGORIES} />
          </select></label>
          <label>Priority<select name="priority" defaultValue="medium"><Options values={PRIORITIES} /></select></label>
        </div>
        <p className="hint">Use Urgent only when you or your team can’t work at all.</p>
      </ActionForm>
    </>
  );
}

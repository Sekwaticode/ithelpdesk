"use client";

import Link from "next/link";
import { useActionState } from "react";
import { changeStatusAction, reportAction, type ReplyState } from "@/app/ticket-actions";
import { Options } from "@/components/ticket-ui";
import { STATUSES, type Status } from "@/lib/constants";

export function ReportForm() {
  const [state, action, pending] = useActionState(reportAction, {});
  if (state.reference) {
    return (
      <section className="narrow stack" role="status">
        <h1>Thanks, we’ve got it</h1>
        <p>Your reference is <strong>{state.reference}</strong>. A technician will look at it and reply on the ticket page.</p>
        <Link className="button" href={`/tickets/${state.reference}`}>View your ticket</Link>
        <Link href="/tickets">Back to my tickets</Link>
      </section>
    );
  }
  return (
    <form action={action} className="narrow stack">
      <h1>Report a problem</h1>
      <label>
        What’s going wrong?
        <textarea name="problem" rows={5} maxLength={5000} required defaultValue={state.problem}
          placeholder="The printer at the front desk won’t print" aria-describedby="problem-error" />
        <span id="problem-error" className="message error">{state.errors?.problem}</span>
      </label>
      <label>
        Who or what does it affect?
        <textarea name="affects" rows={2} maxLength={1000} required defaultValue={state.affects}
          placeholder="Everyone at the front desk" aria-describedby="affects-error" />
        <span id="affects-error" className="message error">{state.errors?.affects}</span>
      </label>
      <p className="hint">Please don’t include passwords.</p>
      <button className="button" disabled={pending}>{pending ? "Sending…" : "Send"}</button>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}

export function ReplyForm({ action: send }: { action: (state: ReplyState, form: FormData) => Promise<ReplyState> }) {
  const [state, action, pending] = useActionState(send, {});
  return (
    <form action={action} className="stack">
      <label>Reply<textarea name="body" rows={4} maxLength={5000} required defaultValue={state.body} /></label>
      <button className="button" disabled={pending}>{pending ? "Sending…" : "Send reply"}</button>
      <p className={state.error ? "message error" : "message"} role="status">{state.error ?? state.ok}</p>
    </form>
  );
}

export function StatusForm({ ticketId, status }: { ticketId: string; status: Status }) {
  const [state, action, pending] = useActionState(changeStatusAction.bind(null, ticketId), {});
  return (
    <form action={action} className="stack">
      {/* The key resets the menu when the saved status changes. */}
      <label>Status<select key={status} name="status" defaultValue={status}><Options values={STATUSES} /></select></label>
      <button className="button secondary" disabled={pending}>{pending ? "Saving…" : "Save status"}</button>
      <p className={state.error ? "message error" : "message"} role="status">{state.error ?? state.ok}</p>
    </form>
  );
}

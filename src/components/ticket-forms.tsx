"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  approveDraftAction, discardDraftAction, reportAction, runTriageAction, updateDetailsAction, type ReplyState,
} from "@/app/ticket-actions";
import { Options } from "@/components/ticket-ui";
import { CATEGORIES, PRIORITIES, STATUSES, type Category, type Priority, type Status } from "@/lib/constants";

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

export function ReplyForm({ action: send, label = "Reply", secondary }: { label?: string; secondary?: boolean; action: (state: ReplyState, form: FormData) => Promise<ReplyState> }) {
  const [state, action, pending] = useActionState(send, {});
  return (
    <form action={action} className="stack">
      <label>{label}<textarea name="body" rows={4} maxLength={5000} required defaultValue={state.body} /></label>
      <button className={secondary ? "button secondary" : "button"} disabled={pending}>{pending ? "Sending…" : "Send reply"}</button>
      <p className={state.error ? "message error" : "message"} role="status">{state.error ?? state.ok}</p>
    </form>
  );
}

export function DetailsForm({ ticketId, status, priority, category }: {
  ticketId: string; status: Status; priority: Priority; category: Category;
}) {
  const [state, action, pending] = useActionState(updateDetailsAction.bind(null, ticketId), {});
  return (
    <form action={action} className="stack">
      {/* The keys reset each menu when its saved value changes. */}
      <label>Status<select key={status} name="status" defaultValue={status}><Options values={STATUSES} /></select></label>
      <label>Priority<select key={priority} name="priority" defaultValue={priority}><Options values={PRIORITIES} /></select></label>
      <label>Category<select key={category} name="category" defaultValue={category}><Options values={CATEGORIES} /></select></label>
      <button className="button secondary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button>
      <p className={state.error ? "message error" : "message"} role="status">{state.error ?? state.ok}</p>
    </form>
  );
}

export function DraftForm({ ticketId, reply, priority, category }: {
  ticketId: string; reply: string; priority: Priority; category: Category;
}) {
  const [state, approve, approving] = useActionState(approveDraftAction.bind(null, ticketId), {});
  const [discarded, discard, discarding] = useActionState(discardDraftAction.bind(null, ticketId), {});
  const pending = approving || discarding;
  const error = state.error ?? discarded.error;
  return (
    <>
      <form id="draft" action={approve} className="stack">
        <div className="pair" key={`${state.priority} ${state.category}`}>
          <label>Suggested priority
            <select name="priority" defaultValue={state.priority ?? priority}><Options values={PRIORITIES} /></select>
          </label>
          <label>Suggested category
            <select name="category" defaultValue={state.category ?? category}><Options values={CATEGORIES} /></select>
          </label>
        </div>
        <label>Draft reply<textarea name="reply" rows={9} maxLength={5000} required defaultValue={state.reply ?? reply} /></label>
      </form>
      <div className="choices">
        <button form="draft" className="button" disabled={pending}>{approving ? "Sending…" : "Approve and send"}</button>
        <form action={discard}>
          <button className="button secondary" disabled={pending}>{discarding ? "Discarding…" : "Discard draft"}</button>
        </form>
      </div>
      <p className="message error" role="status">{error}</p>
    </>
  );
}

export function RunTriageForm({ ticketId, label }: { ticketId: string; label: string }) {
  const [state, action, pending] = useActionState(runTriageAction.bind(null, ticketId), {});
  return (
    <form action={action} className="stack">
      <button className="button secondary" disabled={pending}>{pending ? "Reading the ticket…" : label}</button>
      <p className="message error" role="status">{state.error}</p>
    </form>
  );
}

import Link from "next/link";
import { DraftForm, RunTriageForm } from "@/components/ticket-forms";
import { Time } from "@/components/ticket-ui";
import type { SavedTriage, Ticket, TicketEvent } from "@/lib/tickets";

const CONFIDENCE = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" };
/** Automatic triage gives up after 30 seconds, so after this long nothing more is coming. */
const STILL_WORKING_MS = 60_000;

export function TriagePanel({ ticket, triage, events }: { ticket: Ticket; triage: SavedTriage | null; events: TicketEvent[] }) {
  if (!triage) return <NoTriage ticket={ticket} events={events} />;
  const decision = events.find((event) => event.event_type === "draft_approved" || event.event_type === "draft_discarded");
  return (
    <section className="details triage" aria-labelledby="triage-title">
      <div className="triage-head">
        <h2 id="triage-title">AI triage</h2>
        {!decision && <span className="badge">Draft, not sent</span>}
        {triage.mode === "sample" && <span className="hint">Sample AI response</span>}
      </div>
      {triage.needs_human_reason && <p className="caution"><strong>Check first:</strong> {triage.needs_human_reason}</p>}
      <p>{triage.summary}</p>
      <p className="hint">{CONFIDENCE[triage.confidence]}</p>
      <div>
        <strong>Suggested fix</strong>
        <ol>{triage.suggested_fix.map((step, index) => <li key={index}>{step}</li>)}</ol>
      </div>
      {decision ? (
        <p className="hint">
          {decision.event_type === "draft_discarded" ? "Draft discarded" : decision.details.edited ? "Edited and sent" : "Approved and sent"}
          {" "}by {decision.actor?.full_name ?? "a technician"} <Time at={decision.created_at} />
        </p>
      ) : (
        <DraftForm ticketId={ticket.id} reply={triage.draft_reply} priority={triage.priority} category={triage.category} />
      )}
    </section>
  );
}

function NoTriage({ ticket, events }: { ticket: Ticket; events: TicketEvent[] }) {
  const failed = events.some((event) => event.event_type === "triage_failed");
  const working = !failed && Date.now() - Date.parse(ticket.created_at) < STILL_WORKING_MS;
  return (
    <section className="details triage" aria-labelledby="triage-title">
      <h2 id="triage-title">{failed ? "AI triage unavailable" : "AI triage"}</h2>
      {working ? (
        <p>The draft is being prepared. <Link href={`/queue/${ticket.reference}`} prefetch={false}>Check again</Link></p>
      ) : (
        <>
          <p>{failed ? "Something went wrong while reading this ticket. You can retry, or reply without it." : "This ticket has no AI triage yet."}</p>
          <RunTriageForm ticketId={ticket.id} label={failed ? "Retry" : "Run AI triage"} />
        </>
      )}
    </section>
  );
}

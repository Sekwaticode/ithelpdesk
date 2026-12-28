import { Time } from "@/components/ticket-ui";
import { LABELS } from "@/lib/constants";
import type { TicketEvent } from "@/lib/tickets";

const label = (value = "") => (LABELS as Record<string, string>)[value] ?? value;

function describe({ event_type, details }: TicketEvent): string {
  switch (event_type) {
    case "status_changed": return `changed the status from ${label(details.from)} to ${label(details.to)}`;
    case "priority_changed": return `changed the priority from ${label(details.from)} to ${label(details.to)}`;
    case "category_changed": return `changed the category from ${label(details.from)} to ${label(details.to)}`;
    case "triage_requested": return "asked for AI triage";
    case "triage_ready": return "drafted a triage";
    case "triage_failed": return "could not triage this ticket";
    case "draft_approved": return details.edited ? "edited and sent the AI draft" : "approved and sent the AI draft";
    case "draft_discarded": return "discarded the AI draft";
    default: return event_type;
  }
}

/** The audit log. Technicians only. */
export function History({ events }: { events: TicketEvent[] }) {
  return (
    <details className="details">
      <summary>History</summary>
      {events.length === 0 ? <p className="hint">Nothing has been changed yet.</p> : (
        <ul className="history">
          {events.map((event) => (
            <li key={event.id}>
              {event.actor?.full_name ?? (event.event_type.startsWith("triage_") ? "The AI" : "The system")} {describe(event)}{" "}
              <Time at={event.created_at} />
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

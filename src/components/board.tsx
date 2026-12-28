"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { startTransition, useOptimistic, useState } from "react";
import { moveTicketAction } from "@/app/ticket-actions";
import { Options, PriorityTag } from "@/components/ticket-ui";
import { LABELS, STATUSES, oneOf, type Status } from "@/lib/constants";
import type { Card } from "@/lib/tickets";

/** One column per status. Drag a card to move it, or use the menu on the card. */
export function Board({ cards, ages }: { cards: Card[]; ages: Record<string, string> }) {
  const [shown, move] = useOptimistic(cards, (current, change: { id: string; status: Status }) =>
    current.map((card) => (card.id === change.id ? { ...card, status: change.status } : card)));
  const [over, setOver] = useState<Status | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>({ text: "" });

  const moveTo = (id: string, status: Status) => {
    const card = shown.find((item) => item.id === id);
    if (!card || card.status === status) return;
    startTransition(async () => {
      move({ id, status });
      const { error } = await moveTicketAction(id, status);
      startTransition(() => setMessage(error ? { text: error, error: true } : { text: `${card.reference} moved to ${LABELS[status]}.` }));
    });
  };
  return (
    <>
      <p className={message.error ? "message error" : "message"} role="status">{message.text}</p>
      <div className="board">
        {STATUSES.map((status) => {
          const column = shown.filter((card) => card.status === status);
          return (
            <section key={status} aria-label={LABELS[status]} data-over={over === status || undefined}
              onDragOver={(event) => { event.preventDefault(); setOver(status); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
              onDrop={(event) => { event.preventDefault(); setOver(null); moveTo(event.dataTransfer.getData("text/plain"), status); }}>
              <header><h2 className={`status status-${status}`}>{LABELS[status]}</h2>{status === "resolved" ? <span className="hint">Latest</span> : <span className="count">{column.length}</span>}</header>
              {column.length === 0 && <p className="slot">Nothing here</p>}
              <ul>
                {column.map((card) => (
                  <li key={card.id} draggable onDragStart={(event) => { event.dataTransfer.setData("text/plain", card.id); event.dataTransfer.effectAllowed = "move"; }}>
                    <span className="hint">{LABELS[card.category]}{card.source === "alert" && " · Alert"}</span>
                    <Link href={`/queue/${card.reference}`} draggable={false}>{card.title}</Link>
                    <span className="hint">{card.company.name}</span>
                    <footer>
                      <PriorityTag priority={card.priority} />
                      <span className="hint">{ages[card.id]}</span>
                      <span className="hint ml-auto inline-flex items-center gap-1"><MessageSquare size={13} aria-hidden="true" />{card.messages[0]?.count ?? 0}<span className="sr-only"> messages</span></span>
                    </footer>
                    <select aria-label={`Move ${card.reference}`} value={card.status} onChange={(event) => { const to = oneOf(STATUSES, event.target.value); if (to) moveTo(card.id, to); }}><Options values={STATUSES} /></select>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { generateTriage } from "./generate";
import type { TriageInput } from "./schema";

/**
 * Triages one ticket and saves the draft for technicians. Never throws: the ticket is already saved, and a failure here
 * only means the technician sees "AI triage unavailable".
 */
export async function triageTicket(ticketId: string, generate = generateTriage): Promise<boolean> {
  try {
    const db = adminClient();
    try {
      const { data: input, error } = await db
        .from("tickets").select("title, description, source").eq("id", ticketId).single<TriageInput>();
      if (error) throw new Error(error.message);
      const saved = await db.from("ticket_triage").insert({ ticket_id: ticketId, ...await generate(input) });
      // 23505: another run finished first, which is just as good.
      if (saved.error && saved.error.code !== "23505") throw new Error(saved.error.message);
      return true;
    } catch (error) {
      console.error(`Triage failed for ticket ${ticketId}:`, error instanceof Error ? error.message : error);
      await db.from("ticket_events").insert({ ticket_id: ticketId, event_type: "triage_failed" });
    }
  } catch (error) {
    console.error("Triage could not start:", error instanceof Error ? error.message : error);
  }
  return false;
}

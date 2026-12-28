import "server-only";
import type { Priority, Status } from "./constants";
import { userClient } from "./supabase/server";

export type TicketRow = {
  id: string; reference: string; title: string; status: Status; priority: Priority; company: { name: string };
};

/** Every ticket the signed-in person may see. There is no company filter here on purpose: the database applies it. */
export async function visibleTickets(): Promise<TicketRow[]> {
  const { data, error } = await (await userClient())
    .from("tickets").select("id, reference, title, status, priority, company:companies(name)")
    .order("created_at", { ascending: false }).overrideTypes<TicketRow[], { merge: false }>();
  if (error) throw new Error(`Could not load tickets: ${error.message}`);
  return data;
}

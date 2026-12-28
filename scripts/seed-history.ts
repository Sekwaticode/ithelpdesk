// Adds two years of invented, already fixed tickets to the sample data, so the charts have something to show.
// Run it after `npm run seed`. It only adds tickets, and refuses to run twice.
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const env = z.object({ NEXT_PUBLIC_SUPABASE_URL: z.url(), SUPABASE_SERVICE_ROLE_KEY: z.string().min(1) }).parse(process.env);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function done<T>(request: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await request;
  if (error || data === null) throw new Error(error?.message ?? "No data");
  return data as NonNullable<T>;
}

const DAY = 86_400_000;
const now = Date.now();
const people = await done(db.from("profiles").select("id, full_name, company_id")
  .in("full_name", ["Maya Lindqvist", "Tom Adeyemi", "Priya Nandakumar", "Luca Ferrand", "Sam Okoro", "Ines Varga"]));
const clients = people.filter((person) => person.company_id);
const technicians = people.filter((person) => !person.company_id);
if (clients.length !== 4 || technicians.length !== 2) throw new Error("The sample people are missing. Run `npm run seed` first.");
if ((await done(db.from("tickets").select("id").lt("created_at", new Date(now - 30 * DAY).toISOString()).limit(1))).length) {
  console.error("There are already tickets older than 30 days, so nothing was added.");
  process.exit(1);
}

const PROBLEMS = [
  ["hardware", "normal", "Printer jams on every second page", "We cleared a worn roller. It should print normally now."],
  ["hardware", "high", "Monitor stays black in the morning", "The cable was loose behind the desk. It's back on."],
  ["hardware", "low", "Keyboard has a sticky key", "We've left a replacement at the front desk."],
  ["software", "normal", "Program asks for an update every day", "The update has gone through, so it will stop asking."],
  ["software", "normal", "Calendar shows meetings twice", "Two copies were connected. We removed the extra one."],
  ["software", "high", "Invoices won't open", "The default program had changed. We've set it back."],
  ["network", "high", "Wi-Fi is slow in the back office", "We moved that room to a quieter channel. It's faster now."],
  ["network", "normal", "Can't reach the shared folder", "Your computer had lost the connection. The folder is back."],
  ["email", "normal", "Email keeps asking me to sign in", "The saved sign-in had expired. It's sorted."],
  ["email", "low", "Set up an out of office message", "That's on, and it will switch itself off when you're back."],
  ["access", "normal", "New starter needs an account", "The account is ready. They can sign in on their first day."],
  ["access", "high", "Locked out after too many tries", "You're unlocked. Please try again now."],
  ["security", "urgent", "Strange pop-up says my computer is infected", "That was a fake warning. We checked the computer and it's clean."],
  ["other", "low", "Can someone move a desk phone?", "The phone is moved and working."],
];

// The same tickets every time: a small random number generator with a fixed start.
let state = 20_261_228;
const random = () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];

const tickets: Record<string, unknown>[] = [];
const messages: Record<string, unknown>[] = [];
for (let age = 725; age > 8; age--) {
  const day = new Date(now - age * DAY);
  const weekend = [0, 6].includes(day.getUTCDay());
  // A little busier each month, and quiet at weekends.
  const expected = (weekend ? 0.12 : 0.75) * (0.7 + (725 - age) / 1200) * (0.75 + 0.35 * Math.sin(day.getUTCMonth()));
  for (let left = expected; random() < left; left -= 0.6) {
    const alert = random() < 0.12;
    const client = pick(clients);
    const created = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()) + (alert ? random() * 24 : 7 + 10 * random() ** 1.3) * 3_600_000;
    const replied = created + (0.2 + 6.5 * random() ** 2.4) * 3_600_000;
    const fixed = Math.min(now - 7.5 * DAY, replied + (0.5 + 60 * random() ** 3) * 3_600_000);
    const [category, priority, title, answer] = alert ? ["hardware", "high", "SERVER-01: backup did not finish", "Backup ran again and finished."] : pick(PROBLEMS);
    const id = crypto.randomUUID();
    tickets.push({
      // Numbers below the 1001 that real references start from.
      id, reference: `TD-${200 + tickets.length}`, company_id: client.company_id, created_by: alert ? null : client.id, source: alert ? "alert" : "client",
      title, description: title, category, priority, status: "resolved",
      created_at: new Date(created).toISOString(), updated_at: new Date(fixed).toISOString(), resolved_at: new Date(fixed).toISOString(),
    });
    if (replied < fixed) messages.push({ ticket_id: id, author_id: pick(technicians).id, body: answer, created_at: new Date(replied).toISOString() });
  }
}
if (tickets.length > 800) throw new Error("Too many tickets for the free reference numbers.");
await done(db.from("tickets").insert(tickets).select("id"));
await done(db.from("messages").insert(messages).select("id"));
console.log(`Added ${tickets.length} fixed tickets from the last two years.`);

// Fills an empty database with demo accounts and tickets.
import { randomBytes } from "node:crypto";
import { closeDb, getDb } from "../src/lib/db.ts";
import { addComment, createTicket, updateTicket } from "../src/lib/tickets.ts";
import { registerUser, setRole } from "../src/lib/users.ts";

const db = getDb();
if ((await db.query("SELECT 1 FROM users LIMIT 1")).length) {
  console.error("The database already has users, so nothing was added.");
  process.exit(1);
}

const password = randomBytes(9).toString("base64url");
const admin = await registerUser(db, { name: "Demo Admin", email: "admin@example.com", password });
const agent = await registerUser(db, { name: "Demo Agent", email: "agent@example.com", password });
const requester = await registerUser(db, { name: "Demo Requester", email: "requester@example.com", password });
await setRole(db, admin, agent.id, "agent");
agent.role = "agent";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const samples = [
  ["VPN drops every few minutes", "Since this morning the VPN disconnects about every five minutes.", "network", "high", 30],
  ["Whole finance team locked out of payroll", "Everyone gets “account disabled” when signing in.", "access", "urgent", 1],
  ["Second monitor not detected", "The monitor worked on my old laptop but not on the new one.", "hardware", "medium", 20],
  ["Please install Visio", "I need it for the process maps due next month.", "software", "low", 50],
] as const;
const ids: number[] = [];
for (const [title, description, category, priority, age] of samples) {
  ids.push(await createTicket(db, requester, { title, description, category, priority }, hoursAgo(age)));
}
await updateTicket(db, agent, ids[2], { status: "waiting", priority: "medium", category: "hardware", assigneeId: agent.id });
await addComment(db, agent, ids[2], { body: "Which cable are you using, HDMI or USB-C?", internal: false });
await addComment(db, agent, ids[2], { body: "Probably the dock firmware again.", internal: true });

await closeDb();
console.log(`Demo accounts: admin@example.com, agent@example.com, requester@example.com\nPassword for all three: ${password}`);

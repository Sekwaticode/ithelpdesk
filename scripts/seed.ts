// Fills an empty database with demo accounts and tickets.
import { randomBytes } from "node:crypto";
import { getDb } from "../src/lib/db.ts";
import { addComment, createTicket, updateTicket } from "../src/lib/tickets.ts";
import { registerUser, setRole } from "../src/lib/users.ts";

const db = getDb();
if (db.prepare("SELECT 1 FROM users LIMIT 1").get()) {
  console.error("The database already has users, so nothing was added.");
  process.exit(1);
}

const password = randomBytes(9).toString("base64url");
const admin = await registerUser(db, { name: "Demo Admin", email: "admin@example.com", password });
const agent = await registerUser(db, { name: "Demo Agent", email: "agent@example.com", password });
const requester = await registerUser(db, { name: "Demo Requester", email: "requester@example.com", password });
setRole(db, admin, agent.id, "agent");
agent.role = "agent";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const samples = [
  ["VPN drops every few minutes", "Since this morning the VPN disconnects about every five minutes.", "network", "high", 30],
  ["Whole finance team locked out of payroll", "Everyone gets “account disabled” when signing in.", "access", "urgent", 1],
  ["Second monitor not detected", "The monitor worked on my old laptop but not on the new one.", "hardware", "medium", 20],
  ["Please install Visio", "I need it for the process maps due next month.", "software", "low", 50],
] as const;
const ids = samples.map(([title, description, category, priority, age]) =>
  createTicket(db, requester, { title, description, category, priority }, hoursAgo(age)),
);
updateTicket(db, agent, ids[2], { status: "waiting", priority: "medium", category: "hardware", assigneeId: agent.id });
addComment(db, agent, ids[2], { body: "Which cable are you using, HDMI or USB-C?", internal: false });
addComment(db, agent, ids[2], { body: "Probably the dock firmware again.", internal: true });

console.log(`Demo accounts: admin@example.com, agent@example.com, requester@example.com\nPassword for all three: ${password}`);

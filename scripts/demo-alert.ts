// Sends a correctly signed, invented monitoring alert to the app, as a monitoring tool would.
// Another address: npm run demo:alert -- https://your-site.example
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, secretSchema, sign, type Alert } from "../src/lib/alerts.ts";

const env = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(), SUPABASE_SERVICE_ROLE_KEY: z.string().min(1), ALERT_WEBHOOK_SECRET: secretSchema,
}).safeParse(process.env);
if (!env.success) {
  console.error(`Check .env.local: ${env.error.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; ")}`);
  process.exit(1);
}
const site = process.argv[2] ?? "http://localhost:3000";

// A real monitoring tool would be given its customer's id once. The demo looks it up.
const db = createClient(env.data.NEXT_PUBLIC_SUPABASE_URL, env.data.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const company = await db.from("companies").select("id").eq("name", "Finch & Tallow Accounting").maybeSingle<{ id: string }>();
if (!company.data) {
  console.error(company.error?.message ?? "The sample companies are missing. Run `npm run seed` first.");
  process.exit(1);
}

const alert: Alert = {
  external_id: `demo-${randomUUID()}`, company_id: company.data.id, device: "SERVER-02", alert_type: "disk_space",
  message: "Drive D: is 97% full", occurred_at: new Date().toISOString(),
};
const body = JSON.stringify(alert);
const timestamp = String(Math.floor(Date.now() / 1000));
try {
  const response = await fetch(new URL("/api/webhooks/alerts", site), {
    method: "POST", body, signal: AbortSignal.timeout(60_000),
    headers: { "content-type": "application/json", [TIMESTAMP_HEADER]: timestamp, [SIGNATURE_HEADER]: sign(env.data.ALERT_WEBHOOK_SECRET, timestamp, body) },
  });
  const answer = await response.text();
  if (response.ok) console.log(`Alert accepted. New ticket: ${JSON.parse(answer).ticket}`);
  else {
    console.error(`The app refused the alert (${response.status}): ${answer.slice(0, 200)}`);
    process.exitCode = 1;
  }
} catch {
  console.error(`Could not reach ${site}. Is the app running? Start it with: npm run dev`);
  process.exitCode = 1;
}

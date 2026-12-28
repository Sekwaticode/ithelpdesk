import { after } from "next/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, alertSchema, alertTicket, secretSchema, verify } from "@/lib/alerts";
import { adminClient } from "@/lib/supabase/admin";
import { triageTicket } from "@/lib/triage/run";

const MAX_BODY = 20_000;
const refuse = (status: number, error: string) => Response.json({ error }, { status });

/** Turns a signed monitoring alert into a ticket. Nothing in the request is read as data until the signature is right. */
export async function POST(request: Request) {
  const secret = secretSchema.safeParse(process.env.ALERT_WEBHOOK_SECRET);
  if (!secret.success) {
    console.error("Alert refused:", secret.error.issues[0].message);
    return refuse(503, "Alerts are not set up");
  }
  if (Number(request.headers.get("content-length")) > MAX_BODY) return refuse(413, "Too large");
  const body = await request.text();
  if (body.length > MAX_BODY) return refuse(413, "Too large");
  if (!verify(secret.data, request.headers.get(TIMESTAMP_HEADER), request.headers.get(SIGNATURE_HEADER), body)) {
    return refuse(401, "Bad or expired signature");
  }

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return refuse(400, "Not valid JSON");
  }
  const alert = alertSchema.safeParse(json);
  if (!alert.success) return refuse(422, `Check these fields: ${[...new Set(alert.error.issues.map(({ path }) => path.join(".") || "body"))].join(", ")}`);

  const { title, description } = alertTicket(alert.data);
  const { data, error } = await adminClient()
    .rpc("receive_alert", { alert_id: alert.data.external_id, company: alert.data.company_id, alert_title: title, alert_description: description })
    .single<{ ticket: string; ticket_reference: string; is_new: boolean }>();
  if (error) {
    if (error.code === "23503") return refuse(422, "Unknown company_id");
    console.error("Alert could not be saved:", error.message);
    return refuse(500, "Could not save the alert. Please send it again.");
  }
  if (data.is_new) after(() => triageTicket(data.ticket));
  return Response.json({ ticket: data.ticket_reference, duplicate: !data.is_new }, { status: data.is_new ? 201 : 200 });
}

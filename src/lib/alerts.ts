import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Shared by the webhook and `npm run demo:alert`, so both sign in exactly the same way.

export const TIMESTAMP_HEADER = "x-triagedesk-timestamp";
export const SIGNATURE_HEADER = "x-triagedesk-signature";
const MAX_AGE_SECONDS = 5 * 60;

export const secretSchema = z.string("ALERT_WEBHOOK_SECRET is not set").min(32, "ALERT_WEBHOOK_SECRET must be at least 32 characters");

/** `timestamp` is in whole seconds since 1970. It is signed too, so an old request cannot be sent again with a new time. */
export const sign = (secret: string, timestamp: string, body: string) =>
  createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

export function verify(secret: string, timestamp: string | null, signature: string | null, body: string, now = Date.now()): boolean {
  if (!timestamp || !signature || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(sign(secret, timestamp, body));
  const given = Buffer.from(signature);
  // Takes the same time however much of the signature is right, so it cannot be guessed piece by piece.
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const text = (max: number) => z.string().trim().min(1).max(max);
export const alertSchema = z.object({
  external_id: text(200), company_id: z.uuid(), device: text(100), alert_type: text(100), message: text(2000),
  occurred_at: z.iso.datetime({ offset: true }),
});
export type Alert = z.infer<typeof alertSchema>;

const TITLE_LIMIT = 140;
export function alertTicket({ device, alert_type, message, occurred_at }: Alert) {
  const title = `${device}: ${message}`.replace(/\s+/g, " ");
  return {
    title: title.length > TITLE_LIMIT ? `${title.slice(0, TITLE_LIMIT - 1)}…` : title,
    description: `Monitoring alert\nDevice: ${device}\nType: ${alert_type}\nTime: ${new Date(occurred_at).toISOString().slice(0, 16).replace("T", " ")} UTC\n${message}`,
  };
}

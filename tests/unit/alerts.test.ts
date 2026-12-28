import { expect, test } from "vitest";
import { alertSchema, alertTicket, sign, verify } from "@/lib/alerts";

const SECRET = "a-test-secret-of-at-least-32-characters";
const NOW = Date.parse("2027-01-04T08:15:30Z");
const at = (secondsAgo: number) => String(NOW / 1000 - secondsAgo);
const body = '{"message":"Drive C: is 95% full"}';
const alert = { external_id: "alert-7781", company_id: "3f0e6f0a-6f0b-4c57-9d0f-2f8c1b0d7a11", device: "SERVER-01", alert_type: "disk_space", message: "Drive C: is 95% full", occurred_at: "2027-01-04T10:15:00+02:00" };

test("only a fresh, matching signature is accepted", () => {
  const good = sign(SECRET, at(0), body);
  expect(verify(SECRET, at(0), good, body, NOW)).toBe(true);
  expect(verify(SECRET, at(299), sign(SECRET, at(299), body), body, NOW)).toBe(true);

  expect(verify(SECRET, at(301), sign(SECRET, at(301), body), body, NOW)).toBe(false); // too old
  expect(verify(SECRET, at(-301), sign(SECRET, at(-301), body), body, NOW)).toBe(false); // from the future
  expect(verify(SECRET, at(0), sign(SECRET, at(301), body), body, NOW)).toBe(false); // old signature, new time
  expect(verify(SECRET, at(0), good, `${body} `, NOW)).toBe(false); // changed body
  expect(verify("another-secret-of-at-least-32-characters", at(0), good, body, NOW)).toBe(false);
  for (const signature of [null, "", "abc", good.slice(1), "0".repeat(64)]) expect(verify(SECRET, at(0), signature, body, NOW)).toBe(false);
  for (const time of [null, "", "soon", "NaN"]) expect(verify(SECRET, time, sign(SECRET, String(time), body), body, NOW)).toBe(false);
});

test("an alert becomes a readable ticket", () => {
  expect(alertTicket(alertSchema.parse(alert))).toEqual({
    title: "SERVER-01: Drive C: is 95% full",
    description: "Monitoring alert\nDevice: SERVER-01\nType: disk_space\nTime: 2027-01-04 08:15 UTC\nDrive C: is 95% full",
  });
  expect(alertTicket({ ...alert, message: "x".repeat(500) }).title).toHaveLength(140);
});

test("incomplete or oversized alerts are refused", () => {
  for (const wrong of [{ company_id: "1" }, { device: " " }, { occurred_at: "yesterday" }, { message: "x".repeat(2001) }, { external_id: undefined }]) {
    expect(alertSchema.safeParse({ ...alert, ...wrong }).success).toBe(false);
  }
});

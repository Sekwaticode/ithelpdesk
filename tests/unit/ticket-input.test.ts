import { expect, test } from "vitest";
import { queueFilters, referenceSchema, replySchema, reportSchema, toTicket } from "@/lib/ticket-input";
import { ago } from "@/lib/time";

test("a report becomes a title and a description", () => {
  const input = reportSchema.parse({ problem: "  Printer\r\nwon't print\0 ", affects: "Front desk" });
  expect(toTicket(input)).toEqual({ title: "Printer won't print", description: "Printer\nwon't print\n\nAffects: Front desk" });
});

test("a long title is shortened without splitting a character", () => {
  const { title } = toTicket({ problem: "🖨".repeat(200), affects: "x" });
  expect([...title]).toHaveLength(140);
  expect(title.isWellFormed()).toBe(true);
});

test("empty, missing and oversized answers are refused", () => {
  for (const bad of ["", "   ", "\0", null, "x".repeat(5001)]) expect(replySchema.safeParse(bad).success).toBe(false);
  expect(replySchema.safeParse(null).error?.issues[0].message).toBe("Please write a message first.");
  expect(reportSchema.safeParse({ problem: "x", affects: " " }).success).toBe(false);
});

test("queue filters ignore anything unrecognised", () => {
  expect(queueFilters({})).toEqual({ status: "open", priority: undefined, company: undefined });
  expect(queueFilters({ status: "bogus", priority: ["high"], company: "1 or 1=1" })).toEqual(queueFilters({}));
  const company = crypto.randomUUID();
  expect(queueFilters({ status: "resolved", priority: "high", company })).toEqual({ status: "resolved", priority: "high", company });
});

test("references must look like TD-1042", () => {
  expect(referenceSchema.safeParse("TD-1042").success).toBe(true);
  for (const bad of ["1042", "TD-", "TD-1,id.neq.x", "td-1042"]) expect(referenceSchema.safeParse(bad).success).toBe(false);
});

test("times read naturally", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  expect(ago("2026-01-10T11:59:30Z", now)).toBe("just now");
  expect(ago("2026-01-10T11:00:00Z", now)).toBe("1 hour ago");
  expect(ago("2026-01-09T11:00:00Z", now)).toBe("yesterday");
});

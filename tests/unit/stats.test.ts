import { expect, test } from "vitest";
import { change, clock, duration, figures, fold, period, prepare, trend, type StatTicket } from "@/lib/stats";

const NOW = Date.parse("2026-06-17T12:00:00Z"); // A Wednesday.
const hours = (n: number) => new Date(NOW - n * 3_600_000).toISOString();
/** A ticket made, answered and fixed so many hours ago. */
const ticket = (made: number, { fixed, answered, ...rest }: Partial<StatTicket> & { fixed?: number; answered?: number } = {}): StatTicket => ({
  created_at: hours(made), updated_at: hours(made), resolved_at: fixed === undefined ? null : hours(fixed), replied_at: answered === undefined ? null : hours(answered),
  status: fixed === undefined ? "new" : "resolved", priority: "normal", category: "email", source: "client", company_id: "a", created_by: "me", ...rest,
});
const rows = (...tickets: StatTicket[]) => prepare(tickets, "UTC");
const today = clock("UTC")(NOW).day;

test("days, hours and weekdays follow the time zone", () => {
  expect(clock("UTC")("2026-12-31T23:30:00Z")).toMatchObject({ year: 2026, month: 11, hour: 23, weekday: 3 });
  expect(clock("Africa/Johannesburg")("2026-12-31T23:30:00Z")).toMatchObject({ year: 2027, month: 0, hour: 1, weekday: 4 });
});

test("reply times count client tickets only, and an unanswered ticket is late once the target has passed", () => {
  const result = period(rows(
    ticket(10, { answered: 9 }), ticket(30, { answered: 20 }), // 1 hour, and 10 hours
    ticket(5), // unanswered for 5 hours: late
    ticket(1), // unanswered for 1 hour: too early to say
    ticket(50, { source: "alert", answered: 20 }),
  ), today - 29, today, NOW);
  expect(result.reported).toBe(5);
  expect(result.firstReply).toBe(5.5 * 60);
  expect(result.onTime).toBeCloseTo(1 / 3);
});

test("averages are empty, not zero, when there is nothing to average", () => {
  const { last30, fixedShare, open } = figures([], NOW, "UTC");
  expect([open, last30.reported, last30.firstReply, last30.timeToFix, last30.onTime, fixedShare]).toEqual([0, 0, null, null, null, null]);
});

test("open tickets are counted now and as they stood before", () => {
  const { open, urgent, openHistory, fixedShare } = figures(rows(
    ticket(24 * 70, { fixed: 24 * 40 }), ticket(24 * 45, { fixed: 24 * 2 }), ticket(24 * 5, { priority: "urgent" }), ticket(24 * 4, { fixed: 24 }),
  ), NOW, "UTC");
  expect({ open, urgent, openHistory, fixedShare }).toEqual({ open: 1, urgent: 1, openHistory: [1, 1, 1], fixedShare: 0.5 });
});

test("a trend covers the whole period once and ends today", () => {
  const list = rows(ticket(1), ticket(24 * 6, { fixed: 24 * 3 }), ticket(24 * 7));
  const week = trend(list, 7, today);
  expect(week).toHaveLength(7);
  expect(week.at(-1)).toMatchObject({ label: "17 Jun", reported: 1 });
  expect(week.reduce((sum, { reported }) => sum + reported, 0)).toBe(2);
  expect(trend(list, 364, today).at(-1)).toMatchObject({ reported: 3, fixed: 1 });
});

test("small categories are folded into Other without losing any tickets", () => {
  const slices = [{ label: "Email", value: 5 }, { label: "Other", value: 4 }, { label: "Access", value: 2 }, { label: "Network", value: 1 }];
  expect(fold(slices, 2)).toEqual([{ label: "Email", value: 5 }, { label: "Access", value: 2 }, { label: "Other", value: 5 }]);
});

test("changes and durations read well", () => {
  expect([change(3, 2), change(3, 0), change(null, 2)]).toEqual([0.5, null, null]);
  expect([duration(null), duration(42), duration(150), duration(4320)]).toEqual(["–", "42 min", "2.5 h", "3.0 days"]);
});

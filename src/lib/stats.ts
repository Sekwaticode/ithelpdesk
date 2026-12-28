import { CATEGORIES, LABELS, type Category, type Priority, type Status } from "./constants.ts";

// Every number on the dashboard, analytics and customer pages is worked out here, from real ticket rows.

export type StatTicket = {
  created_at: string; resolved_at: string | null; updated_at: string; status: Status; priority: Priority; category: Category;
  source: "client" | "alert"; company_id: string; created_by: string | null;
  /** When a technician first answered. */
  replied_at: string | null;
};
export type Slice = { label: string; value: number };
export type Year = { reported: number[]; fixed: number[] };
export type Period = {
  reported: number; fixed: number;
  /** Averages in minutes, and a share from 0 to 1. Null when there is nothing to average. */
  firstReply: number | null; timeToFix: number | null; onTime: number | null;
};
export type Figures = {
  open: number; urgent: number; waiting: number;
  /** Open tickets 60 days ago, 30 days ago and now. */
  openHistory: number[];
  last30: Period; before: Period;
  /** Of the tickets reported in the last 30 days, the share already fixed. */
  fixedShare: number | null;
  weekly: number[]; weeklyReply: number[];
  thisYear: Year; lastYear: Year;
  heat: number[][]; categories: Slice[];
};

export const REPLY_TARGET_HOURS = 4;
export const RANGES = [7, 30, 90, 364] as const;
export type Range = (typeof RANGES)[number];

const DAY = 86_400_000;
const MINUTE = 60_000;

type Moment = { day: number; hour: number; weekday: number; year: number; month: number };

/** Splits a time into calendar parts in the given time zone. `day` counts whole days, so days can be subtracted. */
export function clock(timeZone: string) {
  const format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" });
  return (time: string | number): Moment => {
    const part = Object.fromEntries(format.formatToParts(new Date(time)).map(({ type, value }) => [type, Number(value)]));
    const midnight = Date.UTC(part.year, part.month - 1, part.day);
    return { day: midnight / DAY, hour: part.hour, weekday: (new Date(midnight).getUTCDay() + 6) % 7, year: part.year, month: part.month - 1 };
  };
}

type Row = StatTicket & { made: Moment; done: Moment | null };

export function prepare(tickets: StatTicket[], timeZone: string): Row[] {
  const at = clock(timeZone);
  return tickets.map((ticket) => ({ ...ticket, made: at(ticket.created_at), done: ticket.resolved_at ? at(ticket.resolved_at) : null }));
}

const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const minutes = (from: string, to: string) => Math.max(0, (Date.parse(to) - Date.parse(from)) / MINUTE);
const count = <T,>(items: T[], test: (item: T) => boolean) => items.reduce((n, item) => n + (test(item) ? 1 : 0), 0);

/** What happened from `first` to `last`, both included. Reply times leave out monitoring alerts, where no one is waiting. */
export function period(rows: Row[], first: number, last: number, now: number): Period {
  const made = rows.filter(({ made }) => made.day >= first && made.day <= last);
  const done = rows.filter(({ done }) => done && done.day >= first && done.day <= last);
  const asked = made.filter(({ source }) => source === "client");
  // A ticket counts as late once the target has passed, answered or not. Newer unanswered ones are not judged yet.
  const judged = asked.flatMap((row) => {
    if (row.replied_at) return [minutes(row.created_at, row.replied_at) <= REPLY_TARGET_HOURS * 60 ? 1 : 0];
    return !row.done && now - Date.parse(row.created_at) > REPLY_TARGET_HOURS * 60 * MINUTE ? [0] : [];
  });
  return {
    reported: made.length, fixed: done.length,
    firstReply: average(asked.flatMap((row) => (row.replied_at ? [minutes(row.created_at, row.replied_at)] : []))),
    timeToFix: average(done.map((row) => minutes(row.created_at, row.resolved_at!))),
    onTime: average(judged),
  };
}

const openOn = (rows: Row[], day: number) => count(rows, ({ made, done }) => made.day <= day && (!done || done.day > day));

/** Weekday columns, and four parts of the day as rows. */
export function heat(rows: Row[], first = -Infinity): number[][] {
  const grid = Array.from({ length: 4 }, () => Array<number>(7).fill(0));
  for (const { made } of rows) if (made.day >= first) grid[made.hour < 8 ? 0 : made.hour < 12 ? 1 : made.hour < 16 ? 2 : 3][made.weekday]++;
  return grid;
}

export function byCategory(rows: Row[], first = -Infinity): Slice[] {
  return CATEGORIES.map((category) => ({ label: LABELS[category], value: count(rows, (row) => row.category === category && row.made.day >= first) }))
    .filter(({ value }) => value > 0).sort((a, b) => b.value - a.value);
}

/** The biggest `keep` slices, with the rest folded into "Other". */
export function fold(slices: Slice[], keep: number): Slice[] {
  const named = slices.filter(({ label }) => label !== LABELS.other);
  const top = named.slice(0, keep);
  const rest = slices.filter((slice) => !top.includes(slice)).reduce((sum, { value }) => sum + value, 0);
  return rest ? [...top, { label: LABELS.other, value: rest }] : top;
}

function yearOf(rows: Row[], year: number): Year {
  const result = { reported: Array<number>(12).fill(0), fixed: Array<number>(12).fill(0) };
  for (const { made, done } of rows) {
    if (made.year === year) result.reported[made.month]++;
    if (done?.year === year) result.fixed[done.month]++;
  }
  return result;
}

export function figures(rows: Row[], now: number, timeZone: string): Figures {
  const today = clock(timeZone)(now);
  const open = rows.filter(({ status }) => status !== "resolved");
  const recent = rows.filter(({ made }) => made.day > today.day - 30);
  const weeks = (n: number) => Array.from({ length: n }, (_, i) => today.day - 7 * (n - 1 - i));
  return {
    open: open.length,
    urgent: count(open, ({ priority }) => priority === "urgent"),
    waiting: count(open, ({ status }) => status === "waiting_on_client"),
    openHistory: [openOn(rows, today.day - 60), openOn(rows, today.day - 30), open.length],
    last30: period(rows, today.day - 29, today.day, now),
    before: period(rows, today.day - 59, today.day - 30, now),
    fixedShare: recent.length ? count(recent, ({ done }) => done !== null) / recent.length : null,
    weekly: weeks(8).map((end) => period(rows, end - 6, end, now).reported),
    weeklyReply: weeks(10).map((end) => period(rows, end - 6, end, now).firstReply ?? 0),
    thisYear: yearOf(rows, today.year), lastYear: yearOf(rows, today.year - 1),
    heat: heat(rows, today.day - 363),
    categories: fold(byCategory(rows, today.day - 29), 4),
  };
}

export type TrendPoint = { label: string; reported: number; fixed: number };

/** Days for the short ranges, longer steps for the long ones. The last step always ends today. */
export function trend(rows: Row[], range: Range, today: number): TrendPoint[] {
  const size = range === 90 ? 3 : range === 364 ? 14 : 1;
  const name = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
  return Array.from({ length: range / size }, (_, i) => {
    const last = today - size * (range / size - 1 - i);
    const first = last - size + 1;
    const inside = (moment: Moment | null) => moment !== null && moment.day >= first && moment.day <= last;
    return {
      label: size === 1 ? name.format(last * DAY) : `${name.format(first * DAY)} to ${name.format(last * DAY)}`,
      reported: count(rows, ({ made }) => inside(made)), fixed: count(rows, ({ done }) => inside(done)),
    };
  });
}

/** The change from `before` to `now` as a share, or null when there is nothing to compare with. */
export const change = (now: number | null, before: number | null) => (now === null || !before ? null : (now - before) / before);

/** The difference between two shares. */
export const points = (now: number | null, before: number | null) => (now === null || before === null ? null : now - before);

export function duration(value: number | null): string {
  if (value === null) return "–";
  if (value < 60) return `${Math.round(value)} min`;
  if (value < 48 * 60) return `${(value / 60).toFixed(1)} h`;
  return `${(value / 1440).toFixed(1)} days`;
}
export const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value * 100)}%`);

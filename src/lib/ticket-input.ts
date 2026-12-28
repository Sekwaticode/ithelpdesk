import { z } from "zod";
import { CATEGORIES, PRIORITIES, STATUSES, oneOf, type Priority, type Status } from "./constants";

/** Trimmed text. Browsers send CRLF line breaks, and Postgres cannot store NUL characters. */
const text = (max: number, empty: string) =>
  z.string({ error: empty }).transform((value) => value.replaceAll("\0", "").replaceAll("\r\n", "\n").trim())
    .pipe(z.string().min(1, empty).max(max, `Please keep this under ${max.toLocaleString("en")} characters.`));

export const reportSchema = z.object({
  problem: text(5000, "Please tell us what’s going wrong."),
  affects: text(1000, "Please tell us who or what it affects."),
});
export const replySchema = text(5000, "Please write a message first.");
export const detailsSchema = z.object({
  status: z.enum(STATUSES), priority: z.enum(PRIORITIES), category: z.enum(CATEGORIES),
});
export const approvalSchema = z.object({ reply: replySchema, priority: z.enum(PRIORITIES), category: z.enum(CATEGORIES) });
export const statusSchema = z.enum(STATUSES);
export const ticketIdSchema = z.uuid();
export const referenceSchema = z.string().regex(/^TD-\d{1,12}$/);

const TITLE_LENGTH = 140;

/** The first answer becomes the title and the description; the second is added to the description. */
export function toTicket({ problem, affects }: z.infer<typeof reportSchema>) {
  // Split by character, not by code unit, so an emoji at the limit is not cut in half.
  const line = [...problem.replace(/\s+/g, " ")];
  const title = line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1).join("").trimEnd()}…` : line.join("");
  return { title, description: `${problem}\n\nAffects: ${affects}` };
}

export type QueueFilters = { status: Status | "open" | "all"; priority?: Priority; company?: string };

/** Reads the queue's filters from the address. Anything unrecognised is ignored. */
export function queueFilters(params: Record<string, string | string[] | undefined>): QueueFilters {
  const company = z.uuid().safeParse(params.company);
  return {
    status: oneOf([...STATUSES, "open", "all"] as const, params.status) ?? "open",
    priority: oneOf(PRIORITIES, params.priority),
    company: company.success ? company.data : undefined,
  };
}

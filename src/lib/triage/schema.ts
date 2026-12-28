import { z } from "zod";
import { CATEGORIES, PRIORITIES } from "../constants.ts";

const text = (max: number) => z.string().min(1).max(max).regex(/\S/);

/** What the AI must return. Anything else is rejected before it gets near the database. */
export const triageSchema = z.object({
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  summary: text(400),
  suggested_fix: z.array(text(600)).min(1).max(8),
  draft_reply: text(4000),
  confidence: z.enum(["high", "medium", "low"]),
  needs_human_reason: text(600).nullable(),
});

export type Triage = z.infer<typeof triageSchema>;
/** All the AI is told. No names, emails or company. */
export type TriageInput = { title: string; description: string; source: "client" | "alert" };

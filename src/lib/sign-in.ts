import { z } from "zod";
import type { Role } from "./constants";

export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(200),
});

/** Seeded accounts behind the demo buttons. They hold invented data only. */
export const DEMO_EMAILS: Record<Role, string> = { client: "maya@example.com", technician: "sam@example.com" };

export const demoPassword = (env: Record<string, string | undefined>) =>
  env.DEMO_MODE === "true" && env.DEMO_PASSWORD ? env.DEMO_PASSWORD : undefined;

export const ROLES = ["client", "technician"] as const;
export const STATUSES = ["new", "in_progress", "waiting_on_client", "resolved"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export const CATEGORIES = ["hardware", "software", "network", "email", "access", "security", "other"] as const;

export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Category = (typeof CATEGORIES)[number];

/** Where everyone lands after signing in. */
export const HOME = "/dashboard";

/** Each role has its own list of tickets and its own ticket page. */
export const TICKETS: Record<Role, string> = { client: "/tickets", technician: "/queue" };

export const LABELS: Record<Role | Status | Priority | Category, string> = {
  client: "Client", technician: "Technician",
  new: "New", in_progress: "In progress", waiting_on_client: "Waiting on client", resolved: "Resolved",
  low: "Low", normal: "Normal", high: "High", urgent: "Urgent",
  hardware: "Hardware", software: "Software", network: "Network", email: "Email", access: "Access", security: "Security",
  other: "Other",
};

/** The same statuses in the words clients see. */
export const CLIENT_STATUS: Record<Status, string> = {
  new: "We’ve got your request", in_progress: "We’re working on it",
  waiting_on_client: "We need a reply from you", resolved: "Fixed",
};

export function oneOf<T extends string>(options: readonly T[], value: unknown): T | undefined {
  return options.find((option) => option === value);
}

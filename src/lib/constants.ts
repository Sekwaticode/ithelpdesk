export const ROLES = ["requester", "agent", "admin"] as const;
export const STATUSES = ["open", "in_progress", "waiting", "resolved", "closed"] as const;
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export const CATEGORIES = ["hardware", "software", "network", "access", "other"] as const;
export const VIEWS = ["active", "mine", "unassigned", "overdue", "all"] as const;

export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Category = (typeof CATEGORIES)[number];
export type View = (typeof VIEWS)[number];

/** Hours from ticket creation to its deadline. */
export const SLA_HOURS: Record<Priority, number> = { urgent: 4, high: 24, medium: 72, low: 168 };

export const LABELS: Record<Role | Status | Priority | Category | View, string> = {
  requester: "Requester", agent: "Agent", admin: "Admin",
  open: "Open", in_progress: "In progress", waiting: "Waiting on requester", resolved: "Resolved", closed: "Closed",
  low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
  hardware: "Hardware", software: "Software", network: "Network", access: "Access & accounts", other: "Other",
  active: "Active", mine: "Assigned to me", unassigned: "Unassigned", overdue: "Overdue", all: "All tickets",
};

export function oneOf<T extends string>(options: readonly T[], value: unknown): T | undefined {
  return options.find((option) => option === value);
}

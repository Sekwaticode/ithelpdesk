import { LABELS, type Priority, type Status } from "@/lib/constants";

export function Options({ values }: { values: readonly (keyof typeof LABELS)[] }) {
  return values.map((value) => <option key={value} value={value}>{LABELS[value]}</option>);
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`badge status-${status}`}>{LABELS[status]}</span>;
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className={`priority priority-${priority}`}>{LABELS[priority]}</span>;
}

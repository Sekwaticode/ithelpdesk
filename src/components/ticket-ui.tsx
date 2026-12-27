import { LABELS, type Priority, type Status } from "@/lib/constants";

export function Options({ values }: { values: readonly (keyof typeof LABELS)[] }) {
  return values.map((value) => <option key={value} value={value}>{LABELS[value]}</option>);
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status}`}>{LABELS[status]}</span>;
}

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className={`priority priority-${priority}`}>{LABELS[priority]}</span>;
}

export function Avatar({ name }: { name: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0].toUpperCase()).join("");
  return <span className="avatar" aria-hidden="true">{initials}</span>;
}

export function Logo() {
  return (
    <span className="logo" aria-hidden="true">
      <svg viewBox="6 6 20 20" width="22" height="22">
        <path d="M7 11h18v3.2a2 2 0 0 0 0 3.6V21H7v-3.2a2 2 0 0 0 0-3.6z" fill="currentColor" />
      </svg>
    </span>
  );
}

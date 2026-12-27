export function duration(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

export function ago(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  return ms < 60_000 ? "just now" : `${duration(ms)} ago`;
}

export function due(iso: string): string {
  const ms = Date.parse(iso) - Date.now();
  return ms < 0 ? `${duration(ms)} overdue` : `Due in ${duration(ms)}`;
}

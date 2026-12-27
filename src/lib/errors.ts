/** An error whose message is safe to show to the user. */
export class AppError extends Error {}

/** Trims and checks the length. Also drops NUL characters, which Postgres cannot store. */
export function text(value: unknown, label: string, max: number, min = 1): string {
  const result = typeof value === "string" ? value.replaceAll("\0", "").trim() : "";
  if (result.length < min) {
    throw new AppError(min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`);
  }
  if (result.length > max) throw new AppError(`${label} must be ${max} characters or fewer.`);
  return result;
}

import Link from "next/link";

export function NotFoundMessage() {
  return (
    <section className="empty">
      <h1>Not found</h1>
      <p>This page or ticket doesn’t exist, or you don’t have access to it.</p>
      <Link href="/">Back to tickets</Link>
    </section>
  );
}

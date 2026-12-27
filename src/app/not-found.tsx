import Link from "next/link";

export default function NotFound() {
  return (
    <main className="auth">
      <h1>Not found</h1>
      <p>This page or ticket doesn’t exist, or you don’t have access to it.</p>
      <Link href="/">Back to tickets</Link>
    </main>
  );
}

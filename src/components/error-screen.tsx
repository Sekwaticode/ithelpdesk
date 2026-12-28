"use client";

import { useEffect } from "react";

export function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <section className="empty" role="alert">
      <h1>We couldn’t load this page</h1>
      <p>It’s a problem on our side, and nothing you’ve sent has been lost. Please try again in a moment.</p>
      <button className="button" onClick={() => retry()}>Try again</button>
    </section>
  );
}

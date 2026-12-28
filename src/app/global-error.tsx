"use client";

/** Last resort: the page frame itself failed, so this cannot rely on the app's fonts or styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ colorScheme: "light dark", fontFamily: "system-ui, sans-serif", maxWidth: "26rem", margin: "20vh auto", padding: "0 1rem" }}>
        <title>TriageDesk</title>
        <h1>We couldn’t load TriageDesk</h1>
        <p>It’s a problem on our side. Please try again in a moment.</p>
        <button onClick={() => retry()}>Try again</button>
      </body>
    </html>
  );
}

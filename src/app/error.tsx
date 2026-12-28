"use client";

import { ErrorScreen } from "@/components/error-screen";

/** For failures outside the signed-in pages, or before their frame has loaded. */
export default function RootError(props: { error: unknown; retry: () => void }) {
  return <main className="auth"><ErrorScreen {...props} /></main>;
}

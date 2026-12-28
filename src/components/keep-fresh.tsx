"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { publicEnv } from "@/lib/env";

const EVERY = 60_000;
const GATHER = 400; // One new ticket causes several signals, so wait a moment and fetch once.

/**
 * Fetches fresh data once a minute while the page is being looked at, and straight away on a signal if `live`. The signal
 * says only that something changed: the data itself always comes through the server. Anything half typed stays put.
 */
export function KeepFresh({ live }: { live: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let missed = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      waiting = undefined;
      missed = document.visibilityState !== "visible";
      if (!missed) router.refresh();
    };
    const soon = () => { waiting ??= setTimeout(refresh, GATHER); };
    const onVisible = () => { if (missed) refresh(); };
    const timer = setInterval(refresh, EVERY);
    document.addEventListener("visibilitychange", onVisible);

    let stopped = false;
    let disconnect = () => {};
    if (live) {
      import("@supabase/supabase-js").then(({ RealtimeClient }) => {
        if (stopped) return;
        const { url, anonKey } = publicEnv();
        const socket = new RealtimeClient(`${url}/realtime/v1`, { params: { apikey: anonKey }, accessToken: async () => anonKey });
        socket.channel("tickets", { config: { private: true } })
          .on("broadcast", { event: "changed" }, soon)
          // Also after a lost connection comes back, when signals may have been missed.
          .subscribe((status) => { if (status === "SUBSCRIBED") soon(); });
        disconnect = () => { void socket.removeAllChannels(); void socket.disconnect(); };
      }).catch(() => {}); // Without the signal, the page still refreshes every minute.
    }
    return () => {
      stopped = true;
      disconnect();
      clearInterval(timer);
      clearTimeout(waiting);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, live]);
  return null;
}

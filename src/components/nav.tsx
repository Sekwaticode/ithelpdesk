"use client";

import { Bell, CircleHelp, Kanban, MessageSquare, Plus, Settings, Ticket, TriangleAlert, CircleCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { HOME, TICKETS, type Role } from "@/lib/constants";
import type { Notice } from "@/lib/tickets";
import { ago } from "@/lib/time";

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function Tabs({ role, open }: { role: Role; open: number }) {
  const path = usePathname();
  const tabs = [
    { href: HOME, label: "Dashboard" }, { href: TICKETS[role], label: "Tickets", count: open },
    ...(role === "technician" ? [{ href: "/customers", label: "Customers" }] : []),
    { href: "/messages", label: "Messages" }, { href: "/analytics", label: "Analytics" },
  ];
  // On a phone the row scrolls, so bring the current tab into view.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (row.current && current) row.current.scrollLeft = current.offsetLeft - (row.current.clientWidth - current.offsetWidth) / 2;
  }, [path]);
  return (
    <nav ref={row} className="tabs" aria-label="Pages">
      {tabs.map(({ href, label, count }) => (
        <Link key={href} href={href} aria-current={under(path, href) ? "page" : undefined}>
          {under(path, href) && <motion.span layoutId="tab" className="tab-pill" transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} />}
          {label}{count ? <span className="count">{count}<span className="sr-only"> open</span></span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function DockLinks({ role }: { role: Role }) {
  const path = usePathname();
  const links = [
    role === "technician" ? { href: "/workspace", label: "Workspace", Icon: Kanban } : { href: "/report", label: "Report a problem", Icon: Plus },
    { href: "/settings", label: "Settings", Icon: Settings }, { href: "/help", label: "Help centre", Icon: CircleHelp },
  ];
  return links.map(({ href, label, Icon }) => (
    <Link key={href} href={href} aria-label={label} aria-current={under(path, href) ? "page" : undefined}>
      <Icon size={18} aria-hidden="true" /><span className="tip" aria-hidden="true">{label}</span>
    </Link>
  ));
}

const ICONS = { ticket: Ticket, message: MessageSquare, fixed: CircleCheck, problem: TriangleAlert };

/** What is read is remembered in this browser, so people sharing a demo account do not clear each other's list. */
export function Notifications({ notices, seen, cookie }: { notices: Notice[]; seen: number; cookie: string }) {
  const [open, setOpen] = useState(false);
  const [readUntil, setReadUntil] = useState(seen);
  const box = useRef<HTMLDivElement>(null);
  const unread = notices.filter(({ at }) => Date.parse(at) > readUntil).length;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    const onDown = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown);
    return () => { removeEventListener("keydown", onKey); removeEventListener("pointerdown", onDown); };
  }, [open]);

  const markRead = () => {
    const latest = Date.parse(notices[0].at);
    document.cookie = `${cookie}=${latest}; path=/; max-age=31536000; samesite=lax`;
    setReadUntil(latest);
  };
  return (
    <div ref={box} className="contents">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
        <Bell size={18} aria-hidden="true" />{unread > 0 && <span className="unread" />}
        {!open && <span className="tip" aria-hidden="true">Notifications</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.section className="notices" aria-label="Notifications" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
            <header><strong>Notifications</strong>{unread > 0 && <button type="button" onClick={markRead}>Mark all read</button>}</header>
            {notices.length === 0 && <p className="hint p-4">Nothing yet.</p>}
            <ul>
              {notices.map(({ id, kind, text, href, at }) => {
                const Icon = ICONS[kind];
                const fresh = Date.parse(at) > readUntil;
                return (
                  <li key={id} className={fresh ? "fresh" : undefined}>
                    <Link href={href} onClick={() => setOpen(false)}>
                      <span className="notice-icon"><Icon size={16} aria-hidden="true" /></span>
                      <span>{text}<small className="hint block">{ago(at)}{fresh && " · new"}</small></span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

const EVERY = 60_000;
/** Fetches fresh data once a minute while the page is being looked at. Anything half typed stays where it is. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, EVERY);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

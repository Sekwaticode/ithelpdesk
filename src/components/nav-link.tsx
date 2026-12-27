"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** Sidebar link; `view` marks a queue on the home page, which defaults to "active". */
export function NavLink({ href, view, children }: { href: string; view?: string; children: ReactNode }) {
  const pathname = usePathname();
  const currentView = useSearchParams().get("view") ?? "active";
  const current = view ? pathname === "/" && currentView === view : pathname === href;
  return <Link href={href} aria-current={current ? "page" : undefined}>{children}</Link>;
}

"use client";

import { MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

/** Queue tab in the top bar. The ink pill glides to whichever tab is current. */
export function ViewTab({ view, children }: { view: string; children: ReactNode }) {
  const pathname = usePathname();
  const currentView = useSearchParams().get("view") ?? "active";
  const current = pathname === "/" && currentView === view;
  return (
    <Link href={`/?view=${view}`} aria-current={current ? "page" : undefined}>
      {current && (
        <MotionConfig reducedMotion="user">
          <motion.span layoutId="tab-pill" className="tab-pill" transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} />
        </MotionConfig>
      )}
      {children}
    </Link>
  );
}

/** Icon link in the dock, with its label as a tooltip. */
export function DockLink({ href, label, children }: { href: string; label: string; children: ReactNode }) {
  const current = usePathname() === href;
  return (
    <Link href={href} aria-label={label} aria-current={current ? "page" : undefined}>
      {children}
      <span className="tip" aria-hidden="true">{label}</span>
    </Link>
  );
}

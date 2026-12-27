import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import { NavLink } from "@/components/nav-link";
import { LABELS, VIEWS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { countViews, isStaff } from "@/lib/tickets";

export default async function DeskLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const counts = countViews(getDb(), user);
  const views = isStaff(user) ? VIEWS : (["active", "all"] as const);
  return (
    <div className="shell">
      <aside>
        <Link href="/" className="brand">IT Help Desk</Link>
        <Link href="/tickets/new" className="button">New ticket</Link>
        <Suspense>
          <nav aria-label="Main">
            {views.map((view) => (
              <NavLink key={view} href={`/?view=${view}`} view={view}>
                {LABELS[view]} <span className={view === "overdue" && counts.overdue ? "count alert" : "count"}>{counts[view]}</span>
              </NavLink>
            ))}
            {user.role === "admin" && <NavLink href="/users">Users</NavLink>}
          </nav>
        </Suspense>
        <div className="account">
          <strong>{user.name}</strong>
          <span className="hint">{LABELS[user.role]}</span>
          <form action={logoutAction}><button className="link">Sign out</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

import { LayoutGrid, LogOut, Plus, Users } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { logoutAction } from "@/app/actions";
import { DockLink, ViewTab } from "@/components/nav-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, Logo } from "@/components/ticket-ui";
import { LABELS, VIEWS } from "@/lib/constants";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { countViews, isStaff } from "@/lib/tickets";

export default async function DeskLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const counts = await countViews(getDb(), user);
  const views = isStaff(user) ? VIEWS : (["active", "all"] as const);
  return (
    <div className="shell">
      <header className="topbar">
        <Link href="/" className="brand"><Logo />IT Help Desk</Link>
        <Suspense>
          <nav className="tabs" aria-label="Queues">
            {views.map((view) => (
              <ViewTab key={view} view={view}>
                {LABELS[view]} <span className={view === "overdue" && counts.overdue ? "count alert" : "count"}>{counts[view]}</span>
              </ViewTab>
            ))}
          </nav>
        </Suspense>
        <div className="account">
          <div className="what"><strong>{user.name}</strong><span className="hint">{LABELS[user.role]}</span></div>
          <Avatar name={user.name} />
        </div>
      </header>
      <nav className="dock" aria-label="Tools">
        <DockLink href="/" label="Tickets"><LayoutGrid size={18} aria-hidden="true" /></DockLink>
        <DockLink href="/tickets/new" label="New ticket"><Plus size={18} aria-hidden="true" /></DockLink>
        {user.role === "admin" && <DockLink href="/users" label="Users"><Users size={18} aria-hidden="true" /></DockLink>}
        <hr />
        <ThemeToggle />
        <form action={logoutAction}>
          <button aria-label="Sign out"><LogOut size={18} aria-hidden="true" /><span className="tip" aria-hidden="true">Sign out</span></button>
        </form>
      </nav>
      <main>{children}</main>
    </div>
  );
}

import { LayoutGrid, LogOut } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/login/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, Logo } from "@/components/ticket-ui";
import { HOME, LABELS } from "@/lib/constants";
import type { Profile } from "@/lib/session";

export function Shell({ profile, children }: { profile: Profile; children: ReactNode }) {
  const home = HOME[profile.role];
  return (
    <div className="shell">
      <header className="topbar">
        <Link href={home} className="brand"><Logo />TriageDesk</Link>
        <span />
        <div className="account">
          <div className="what">
            <strong>{profile.full_name}</strong><span className="hint">{profile.company?.name ?? LABELS[profile.role]}</span>
          </div>
          <Avatar name={profile.full_name} />
        </div>
      </header>
      <nav className="dock" aria-label="Tools">
        <Link href={home} aria-label="Tickets" aria-current="page">
          <LayoutGrid size={18} aria-hidden="true" /><span className="tip" aria-hidden="true">Tickets</span>
        </Link>
        <hr />
        <ThemeToggle />
        <form action={signOutAction}>
          <button aria-label="Sign out"><LogOut size={18} aria-hidden="true" /><span className="tip" aria-hidden="true">Sign out</span></button>
        </form>
      </nav>
      <main>{children}</main>
    </div>
  );
}

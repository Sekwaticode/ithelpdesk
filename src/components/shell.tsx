import { LogOut } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOutAction } from "@/app/login/actions";
import { KeepFresh } from "@/components/keep-fresh";
import { DockLinks, Notifications, Tabs } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar, Logo } from "@/components/ticket-ui";
import { HOME, LABELS } from "@/lib/constants";
import type { Profile } from "@/lib/session";
import { notices, openCount, team } from "@/lib/tickets";

const FACES = 3;

export async function Shell({ profile, children }: { profile: Profile; children: ReactNode }) {
  const [latest, open, members, jar] = await Promise.all([notices(profile), openCount(), team(profile), cookies()]);
  const cookie = `seen-${profile.id}`;
  return (
    <div className="shell">
      <KeepFresh live={profile.role === "technician"} />
      <header className="topbar">
        <Link href={HOME} className="brand">
          <Logo /><span className="grid leading-tight">TriageDesk<small className="hint">{profile.company?.name ?? "IT support"}</small></span>
        </Link>
        <Tabs role={profile.role} open={open} />
        <div className="account">
          {members.length > 1 && (
            <div className="faces" role="img" aria-label={`Your team: ${members.map((member) => member.full_name).join(", ")}`}>
              {members.slice(1, 1 + FACES).map((member) => <Avatar key={member.id} name={member.full_name} />)}
              {members.length > 1 + FACES && <span className="avatar">+{members.length - 1 - FACES}</span>}
            </div>
          )}
          <div className="what"><strong>{profile.full_name}</strong><span className="hint">{LABELS[profile.role]}</span></div>
          <Avatar name={profile.full_name} />
        </div>
      </header>
      <nav className="dock" aria-label="Workspace and tools">
        <DockLinks role={profile.role} />
        <hr />
        <Notifications notices={latest} seen={Number(jar.get(cookie)?.value) || 0} cookie={cookie} />
        <ThemeToggle />
        <form action={signOutAction}>
          <button aria-label="Sign out"><LogOut size={18} aria-hidden="true" /><span className="tip" aria-hidden="true">Sign out</span></button>
        </form>
      </nav>
      <main>{children}</main>
    </div>
  );
}

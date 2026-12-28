import type { Metadata } from "next";
import { PageHead } from "@/components/page-head";
import { ThemePicker } from "@/components/theme-toggle";
import { Avatar } from "@/components/ticket-ui";
import { LABELS } from "@/lib/constants";
import { requireProfile } from "@/lib/session";
import { savedTheme } from "@/lib/theme";
import { team } from "@/lib/tickets";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireProfile();
  const [members, theme] = await Promise.all([team(viewer), savedTheme()]);
  return (
    <>
      <PageHead title="Settings" />
      <div className="bento">
        <section className="pane span-6" aria-label="Your profile">
          <header className="card-head"><h2>Your profile</h2></header>
          <ul className="rows"><li><Avatar name={viewer.full_name} /><span><strong>{viewer.full_name}</strong><small className="hint block">{LABELS[viewer.role]} · {viewer.company?.name ?? "IT support"}</small></span></li></ul>
          <p className="hint mt-3">Nobody can change their own role or company here. That keeps each company’s tickets private. {viewer.role === "client" && "If something is wrong, report it and we’ll fix it."}</p>
        </section>
        <section className="pane span-6" aria-label="Appearance">
          <header className="card-head"><h2>Appearance</h2></header>
          <p className="hint mb-3">Applies straight away, in this browser.</p>
          <ThemePicker initial={theme ?? "system"} />
        </section>
        <section className="pane span-12" aria-label="Your team">
          <header className="card-head"><h2>Your team</h2></header>
          <ul className="rows">{members.map((member, i) => <li key={member.id}><Avatar name={member.full_name} /><strong>{member.full_name}{i === 0 && " (you)"}</strong></li>)}</ul>
        </section>
      </div>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { HelpSearch } from "@/components/help-search";
import { PageHead } from "@/components/page-head";
import { HELP } from "@/lib/help";
import { requireProfile } from "@/lib/session";

export const metadata: Metadata = { title: "Help centre" };

export default async function HelpPage() {
  const { role } = await requireProfile();
  return (
    <>
      <PageHead title="Help centre" />
      <HelpSearch answers={HELP[role]} />
      {role === "client" && (
        <section className="pane still-stuck"><div><h2>Still stuck?</h2><p className="hint">Tell us what’s wrong and a technician will reply.</p></div><Link href="/report" className="button">Report a problem</Link></section>
      )}
    </>
  );
}

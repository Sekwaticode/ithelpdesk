import type { Metadata } from "next";
import Link from "next/link";
import { Board } from "@/components/board";
import { PageHead } from "@/components/page-head";
import { requireRole } from "@/lib/session";
import { boardCards, companies } from "@/lib/tickets";
import { ago } from "@/lib/time";

export const metadata: Metadata = { title: "Workspace" };

export default async function WorkspacePage({ searchParams }: PageProps<"/workspace">) {
  await requireRole("technician");
  const [params, everyCompany] = await Promise.all([searchParams, companies()]);
  const company = everyCompany.find(({ id }) => id === params.company)?.id;
  const cards = await boardCards(company);
  return (
    <>
      <PageHead title="Workspace">
        <nav className="tabs" aria-label="Customer">
          <Link href="/workspace" className="chip" aria-current={company ? undefined : "page"}>Everyone</Link>
          {everyCompany.map(({ id, name }) => <Link key={id} href={`/workspace?company=${id}`} className="chip" aria-current={id === company ? "page" : undefined}>{name}</Link>)}
        </nav>
      </PageHead>
      <Board cards={cards} ages={Object.fromEntries(cards.map((card) => [card.id, ago(card.created_at)]))} />
    </>
  );
}

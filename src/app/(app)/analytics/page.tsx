import type { Metadata } from "next";
import Link from "next/link";
import { BarList, CardTitle, Delta, Donut, Heatmap, TrendChart } from "@/components/charts";
import { PageHead } from "@/components/page-head";
import { CLIENT_STATUS, LABELS, PRIORITIES, STATUSES } from "@/lib/constants";
import { requireProfile } from "@/lib/session";
import { RANGES, REPLY_TARGET_HOURS, byCategory, change, clock, duration, heat, percent, period, points, trend } from "@/lib/stats";
import { TIME_ZONE, companies, statTickets } from "@/lib/tickets";

export const metadata: Metadata = { title: "Analytics" };

const NAMES = { 7: "7 days", 30: "30 days", 90: "90 days", 364: "12 months" };

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const viewer = await requireProfile();
  const technician = viewer.role === "technician";
  const asked = Number((await searchParams).days);
  const range = RANGES.find((days) => days === asked) ?? 30;
  const [rows, everyCompany] = await Promise.all([statTickets(), technician ? companies() : []]);
  const now = Date.now();
  const today = clock(TIME_ZONE)(now).day;
  const first = today - range + 1;
  const current = period(rows, first, today, now);
  const before = period(rows, first - range, first - 1, now);
  const inRange = rows.filter(({ made }) => made.day >= first);
  const tiles = [
    { label: "Reported", value: current.reported, change: change(current.reported, before.reported) },
    { label: "Fixed", value: current.fixed, change: change(current.fixed, before.fixed), better: "up" },
    { label: "First reply", value: duration(current.firstReply), change: change(current.firstReply, before.firstReply), better: "down" },
    { label: "Time to fix", value: duration(current.timeToFix), change: change(current.timeToFix, before.timeToFix), better: "down" },
    { label: `Answered in ${REPLY_TARGET_HOURS} h`, value: percent(current.onTime), change: points(current.onTime, before.onTime), better: "up", points: true },
  ] as const;
  const split = technician
    ? PRIORITIES.toReversed().map((priority) => ({ label: LABELS[priority], value: inRange.filter((row) => row.priority === priority).length }))
    : STATUSES.map((status) => ({ label: CLIENT_STATUS[status], value: inRange.filter((row) => row.status === status).length }));
  const steps = [
    { label: "Reported", value: inRange.length },
    { label: "Answered or fixed", value: inRange.filter((row) => row.replied_at || row.done).length },
    { label: "Fixed", value: inRange.filter((row) => row.done).length },
  ];
  const categories = byCategory(rows, first);
  const busiest = everyCompany.map(({ id, name }) => ({ label: name, href: `/customers/${id}`, value: inRange.filter((row) => row.company_id === id).length }))
    .sort((a, b) => b.value - a.value).slice(0, 6);
  return (
    <>
      <PageHead title="Analytics">
        <nav className="tabs" aria-label="Period">
          {RANGES.map((days) => <Link key={days} href={`/analytics?days=${days}`} aria-current={days === range ? "page" : undefined} className="chip">{NAMES[days]}</Link>)}
        </nav>
      </PageHead>
      <section className="tiles five" aria-label={`Key figures, last ${NAMES[range]}`}>
        {tiles.map((tile) => (
          <article key={tile.label} className="tile">
            <h2 className="tile-label">{tile.label}</h2><p className="figure">{tile.value}</p>
            <p className="tile-note">{tile.change === null ? "Nothing earlier to compare" : <><Delta change={tile.change} better={"better" in tile ? tile.better : undefined} points={"points" in tile} /><span className="max-sm:hidden">vs previous {NAMES[range]}</span></>}</p>
          </article>
        ))}
      </section>
      <div className="bento" key={range}>
        <section className="pane span-8" aria-label="Reported and fixed"><TrendChart points={trend(rows, range, today)} /></section>
        <section className="pane span-4" aria-label="From report to fix">
          <CardTitle tip="What has happened so far to the tickets reported in this period.">From report to fix</CardTitle><BarList items={steps} of={steps[0].value} />
        </section>
        <section className="pane span-5" aria-label={technician ? "By priority" : "Where tickets are"}>
          <Donut title={technician ? "By priority" : "Where your tickets are"} tip="Tickets reported in this period." slices={split} ordered empty="No tickets in this period." />
        </section>
        <section className="pane span-7" aria-label="When problems are reported"><Heatmap grid={heat(rows, first)} tip={`This period, by day and time (${TIME_ZONE}).`} /></section>
        <section className={technician ? "pane span-6" : "pane span-12"} aria-label="By category">
          <CardTitle>What goes wrong</CardTitle>{categories.length ? <BarList items={categories} /> : <p className="hint">No tickets in this period.</p>}
        </section>
        {technician && <section className="pane span-6" aria-label="Busiest customers"><CardTitle>Busiest customers</CardTitle><BarList items={busiest} /></section>}
      </div>
    </>
  );
}

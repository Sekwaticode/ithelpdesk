"use client";

import { ArrowRight, Check, Clock, Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Count, Donut, Gauge, Heatmap, InfoDot, KpiTile, MiniBars, MiniRing, MonthChart, Segmented, Spark } from "@/components/charts";
import { TICKETS, type Role } from "@/lib/constants";
import { REPLY_TARGET_HOURS, change, duration, percent, points, type Figures } from "@/lib/stats";

export type Scope = { id: string; label: string; figures: Figures };

const tickets = (n: number) => `${n} ${n === 1 ? "ticket" : "tickets"}`;

/** The headline under the gauge: the one thing worth doing next. */
function next(role: Role, { open, urgent, waiting }: Figures): { title: string; text: string; link: string; href: string } {
  if (role === "client") {
    return waiting
      ? { title: `${tickets(waiting)} ${waiting === 1 ? "needs" : "need"} a reply from you`, text: "We can carry on as soon as you answer.", link: "Reply now", href: "/messages?show=waiting" }
      : { title: open ? "We’re on it" : "Everything is working", text: open ? `${tickets(open)} open. There’s nothing you need to do right now.` : "You have no open tickets.", link: "Report a problem", href: "/report" };
  }
  return urgent
    ? { title: `${urgent} urgent ${urgent === 1 ? "ticket is" : "tickets are"} open`, text: "Start here before anything else.", link: "See urgent tickets", href: "/queue?priority=urgent" }
    : { title: "Nothing urgent is open", text: `${tickets(open)} open in total.`, link: "See the queue", href: "/queue" };
}

function download(scope: Scope, year: number) {
  const { figures } = scope;
  const rows: (string | number)[][] = [
    ["Figure", scope.label], ["Open tickets", figures.open], ["Reported, last 30 days", figures.last30.reported], ["Fixed, last 30 days", figures.last30.fixed],
    ["Average first reply, last 30 days", duration(figures.last30.firstReply)], [`Answered within ${REPLY_TARGET_HOURS} hours`, percent(figures.last30.onTime)], [],
    ["Month", `Reported ${year}`, `Fixed ${year}`],
    ...figures.thisYear.reported.map((reported, i) => [new Date(Date.UTC(year, i)).toLocaleString("en", { month: "long", timeZone: "UTC" }), reported, figures.thisYear.fixed[i]]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\r\n")], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `triagedesk-${scope.id}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Dashboard({ role, scopes, year, month, today, timeZone }: { role: Role; scopes: Scope[]; year: number; month: number; today: string; timeZone: string }) {
  const [id, setId] = useState(scopes[0].id);
  const [exported, setExported] = useState(false);
  const scope = scopes.find((item) => item.id === id) ?? scopes[0];
  const { figures } = scope;
  const { last30, before, openHistory } = figures;
  const list = TICKETS[role];
  const note = next(role, figures);
  return (
    <>
      <div className="toolbar">
        <Segmented label="Which tickets" items={scopes} value={scope.id} onChange={setId} />
        <p className="hint flex items-center gap-1.5 max-md:hidden"><Clock size={15} aria-hidden="true" />{today}</p>
        <button type="button" className="button" onClick={() => { download(scope, year); setExported(true); setTimeout(() => setExported(false), 1600); }}>
          {exported ? <Check size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}{exported ? "Exported" : "Export"}
        </button>
      </div>
      <section className="tiles" aria-label="Key figures">
        <KpiTile label="Open tickets" tip="Everything that isn’t fixed yet. The bars show 60 days ago, 30 days ago and now." value={<Count value={figures.open} />}
          change={change(figures.open, openHistory[1])} better="down" versus="vs 30 days ago" more="See tickets" href={list}><MiniBars values={openHistory} /></KpiTile>
        <KpiTile label="Reported" tip="Problems reported in the last 30 days. The line shows the last 8 weeks." value={<Count value={last30.reported} />}
          change={change(last30.reported, before.reported)} more="See analytics" href="/analytics"><Spark values={figures.weekly} /></KpiTile>
        <KpiTile label="Fixed" tip="Tickets fixed in the last 30 days. The ring shows how many of the problems reported in that time are already fixed." value={<Count value={last30.fixed} />}
          change={change(last30.fixed, before.fixed)} better="up" more="See fixed tickets" href={role === "client" ? "/messages?show=done" : "/queue?status=resolved"}><MiniRing share={figures.fixedShare ?? 0} /></KpiTile>
        <KpiTile label="First reply" tip="The average wait for a first reply, over the last 30 days. The bars show the last 10 weeks." value={last30.firstReply === null ? "–" : <Count value={last30.firstReply} format={duration} />}
          change={change(last30.firstReply, before.firstReply)} better="down" more="See messages" href="/messages"><MiniBars values={figures.weeklyReply} narrow /></KpiTile>
      </section>
      <div className="bento">
        <section className="ocean span-4" aria-label="Reply times">
          <header className="card-head"><h2>Reply times <InfoDot text={`Tickets from the last 30 days that got a first reply within ${REPLY_TARGET_HOURS} hours. Monitoring alerts don’t count.`} /></h2></header>
          <Gauge share={last30.onTime} change={points(last30.onTime, before.onTime)} label={`answered within ${REPLY_TARGET_HOURS} hours`} />
          <div className="mt-4 grid gap-1" aria-live="polite"><h3 className="font-semibold">{note.title}</h3><p className="text-[13px] text-[var(--muted)]">{note.text}</p></div>
          <Link href={note.href} className="mt-auto inline-flex items-center gap-1.5 self-start pt-3.5 text-[13px] font-semibold">{note.link} <ArrowRight size={14} aria-hidden="true" /></Link>
        </section>
        <section className="pane span-8" aria-label="Tickets by month"><MonthChart thisYear={figures.thisYear} lastYear={figures.lastYear} year={year} month={month} /></section>
        <section className="pane span-7" aria-label="When problems are reported"><Heatmap grid={figures.heat} tip={`The last 12 months, by day and time (${timeZone}).`} /></section>
        <section className="pane span-5" aria-label="What goes wrong">
          <Donut title="What goes wrong" tip="Tickets reported in the last 30 days, by category." slices={figures.categories} change={change(last30.reported, before.reported)} empty="No tickets in the last 30 days." />
        </section>
      </div>
    </>
  );
}

"use client";

// The Corbel dashboard's charts (components/ui/corbel-sales-dashboard.tsx), drawn from ticket figures instead of its sample data.

import { ArrowUp, Info } from "lucide-react";
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Slice, TrendPoint, Year } from "@/lib/stats";

type Ease = [number, number, number, number];
const EXPO: Ease = [0.16, 1, 0.3, 1];
const IN_OUT: Ease = [0.65, 0, 0.35, 1];
const CALM: Ease = [0.22, 1, 0.36, 1];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAYPARTS = [["12 AM – 8 AM", "12–8a"], ["8 AM – 12 PM", "8a–12p"], ["12 PM – 4 PM", "12–4p"], ["4 PM – 12 AM", "4p–12a"]];

const whole = (n: number) => Math.round(n).toLocaleString("en");
const plural = (n: number, noun: string) => `${whole(n)} ${noun}${n === 1 ? "" : "s"}`;
/** How far down to push a bar that fills its track from the bottom. */
const drop = (value: number, max: number) => (max > 0 ? (1 - Math.min(1, value / max)) * 100 : 100);

/** A figure that counts to its value from where it is. */
export function Count({ value, format = whole, duration = 1.2, delay = 0 }: { value: number; format?: (n: number) => string; duration?: number; delay?: number }) {
  const reduce = useReducedMotion();
  const current = useMotionValue(0);
  const text = useTransform(current, (n) => format(n));
  useEffect(() => {
    if (reduce) { current.set(value); return; }
    const run = animate(current, value, { duration, delay, ease: [0.33, 1, 0.68, 1] });
    return () => run.stop();
  }, [value, duration, delay, reduce, current]);
  return <motion.span>{text}</motion.span>;
}

/** The change since the period before, or in points for a figure that is already a percentage. Colour says whether it is good news, and the arrow which way it went. */
export function Delta({ change, better = "none", points }: { change: number | null; better?: "up" | "down" | "none"; points?: boolean }) {
  if (change === null) return null;
  const down = change < 0;
  const tone = better === "none" || change === 0 ? "" : (better === "down") === down ? "is-good" : "is-bad";
  return (
    <span className={`delta ${tone} ${down ? "is-down" : ""}`}>
      {change !== 0 && <ArrowUp size={12} strokeWidth={2.4} aria-hidden="true" />}
      <span className="sr-only">{down ? "down " : "up "}</span>{points ? `${Math.abs(change * 100).toFixed(0)} pts` : change >= 2 ? `${Math.round(1 + change)}×` : `${Math.abs(change * 100).toFixed(0)}%`}
    </span>
  );
}

export function InfoDot({ text }: { text: string }) {
  return <span className="info" tabIndex={0} role="note" aria-label={text} title={text}><Info size={14} aria-hidden="true" /></span>;
}

export function CardTitle({ children, tip, aside }: { children: ReactNode; tip?: string; aside?: ReactNode }) {
  return <header className="card-head"><h2>{children} {tip && <InfoDot text={tip} />}</h2>{aside}</header>;
}

/** Equal columns with a pill that slides between them. */
export function Segmented<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  const index = Math.max(0, items.findIndex(({ id }) => id === value));
  return (
    <div role="group" aria-label={label} className="segmented">
      <span className="segmented-track" style={{ width: `calc((100% - 6px) / ${items.length})` }} aria-hidden="true">
        <motion.span initial={false} animate={{ x: `${index * 100}%` }} transition={{ duration: 0.5, ease: EXPO }} />
      </span>
      {items.map((item) => (
        <button key={item.id} type="button" aria-pressed={item.id === value} onClick={() => onChange(item.id)}>{item.label}</button>
      ))}
    </div>
  );
}

export function KpiTile({ label, tip, value, change, better, versus = "vs previous 30 days", more, href, children }: {
  label: string; tip: string; value: ReactNode; change: number | null; better?: "up" | "down"; versus?: string;
  more: string; href: string; children: ReactNode;
}) {
  return (
    <article className="tile">
      <h2 className="tile-label">{label} <InfoDot text={tip} /></h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-2">
          <p className="figure">{value}</p>
          <p className="tile-note">{change === null ? "Nothing earlier to compare" : <><Delta change={change} better={better} /><span className="max-sm:hidden">{versus}</span></>}</p>
        </div>
        <div className="flex h-11 w-[84px] flex-none items-end justify-end max-sm:hidden" aria-hidden="true">{children}</div>
      </div>
      <Link href={href} className="tile-more">{more}</Link>
    </article>
  );
}

/** Small bars where the last one is now. Wide for a few values, narrow for many. */
export function MiniBars({ values, narrow }: { values: number[]; narrow?: boolean }) {
  const max = Math.max(...values) * 1.08;
  return (
    <span className={`flex h-[42px] items-stretch ${narrow ? "gap-[3px]" : "gap-[5px]"}`}>
      {values.map((value, i) => (
        <span key={i} className={`relative overflow-hidden bg-[var(--well)] ${narrow ? "w-[5px] rounded-[3px]" : "w-[13px] rounded-[5px]"}`}>
          <motion.span className="absolute inset-0 rounded-[inherit]" style={{ background: i === values.length - 1 ? "var(--c1)" : "var(--c2)" }}
            initial={{ y: "100%" }} animate={{ y: `${drop(value, max)}%` }} transition={{ duration: 1, ease: EXPO, delay: 0.3 + i * 0.05 }} />
        </span>
      ))}
    </span>
  );
}

export function Spark({ values }: { values: number[] }) {
  const id = useId();
  const low = Math.min(...values), spread = Math.max(...values) - low || 1;
  const points = values.map((value, i) => [4 + i * (76 / (values.length - 1)), 34 - ((value - low) / spread) * 28]);
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [x, y] = points[points.length - 1];
  return (
    <svg viewBox="0 0 84 40" className="h-10 w-[84px] overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--c1)", stopOpacity: 0.28 }} /><stop offset="1" style={{ stopColor: "var(--c1)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <motion.path d={`${line} L80 40 L4 40 Z`} fill={`url(#${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.9 }} />
      <motion.path d={line} fill="none" stroke="var(--c1)" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: IN_OUT, delay: 0.3 }} />
      <circle cx={x} cy={y} r={3.2} fill="var(--tile)" stroke="var(--c1)" strokeWidth={2.2} />
    </svg>
  );
}

export function MiniRing({ share }: { share: number }) {
  return (
    <span className="relative h-[46px] w-[46px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--well)" />
        <motion.circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--c1)" initial={{ pathLength: 0 }} animate={{ pathLength: share }} transition={{ duration: 1.4, ease: IN_OUT, delay: 0.3 }} />
      </svg>
      <b className="absolute inset-0 grid place-items-center text-[11px] font-semibold"><Count value={share * 100} format={(n) => `${Math.round(n)}%`} /></b>
    </span>
  );
}

const TICKS = Array.from({ length: 31 }, (_, i) => {
  const angle = Math.PI - (i / 30) * Math.PI;
  const outer = i % 5 === 0 ? 113 : 109;
  // Rounded, because the server and the browser may differ in the last digit.
  const at = (radius: number) => [(120 + radius * Math.cos(angle)).toFixed(2), (125 - radius * Math.sin(angle)).toFixed(2)];
  return [...at(104), ...at(outer)];
});
const ARC = "M30 125 A90 90 0 0 1 210 125";

/** One moving value drives the arc, the knob, the ticks and the figure. */
export function Gauge({ share, change, label }: { share: number | null; change: number | null; label: string }) {
  const id = useId();
  const reduce = useReducedMotion();
  const score = (share ?? 0) * 100;
  const value = useMotionValue(0);
  useEffect(() => {
    if (reduce) { value.set(score); return; }
    const run = animate(value, score, { duration: 1.5, delay: 0.2, ease: IN_OUT });
    return () => run.stop();
  }, [score, reduce, value]);
  const x = useTransform(value, (n) => 120 + 90 * Math.cos(Math.PI - (n / 100) * Math.PI));
  const y = useTransform(value, (n) => 125 - 90 * Math.sin(Math.PI - (n / 100) * Math.PI));
  const arc = useTransform([x, y], ([toX, toY]) => `M30 125 A90 90 0 0 1 ${toX} ${toY}`);
  const text = useTransform(value, (n) => (share === null ? "–" : `${Math.round(n)}%`));
  const [lit, setLit] = useState(-1);
  useMotionValueEvent(value, "change", (n) => setLit(n > 0.5 ? Math.round((n / 100) * 30) : -1));
  return (
    <div className="relative mx-auto mt-0.5 w-full max-w-[290px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={share === null ? "Nothing to measure yet" : `${Math.round(score)}% ${label}`}>
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: "var(--c2)" }} /><stop offset=".55" style={{ stopColor: "var(--c1)" }} /><stop offset="1" style={{ stopColor: "var(--c3)" }} />
          </linearGradient>
        </defs>
        {TICKS.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i <= lit ? 0.85 : 0.14, transition: "opacity .25s" }} />
        ))}
        <path d={ARC} fill="none" stroke="var(--well)" strokeWidth={16} strokeLinecap="round" />
        {share !== null && (
          <>
            <motion.path d={arc} fill="none" stroke={`url(#${id})`} strokeWidth={16} strokeLinecap="round" />
            <motion.circle r={10} cx={x} cy={y} fill="var(--ocean)" stroke="var(--ink)" strokeWidth={3} />
            <motion.circle r={4} cx={x} cy={y} fill="var(--ink)" />
          </>
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <p className="flex items-center gap-1.5"><motion.b className="text-[34px] font-semibold leading-none tracking-[-0.035em]">{text}</motion.b><Delta change={change} better="up" points /></p>
        <small className="hint">{label}</small>
      </div>
    </div>
  );
}

/** Four even steps that fit the tallest bar. */
function axisMax(top: number) {
  for (let size = 1; ; size *= 10) for (const step of [1, 2, 5]) if (step * size * 4 >= top) return step * size * 4;
}

/** Monthly bars with a lens that glides to the month being read. */
export function MonthChart({ thisYear, lastYear, year, month }: { thisYear: Year; lastYear: Year; year: number; month: number }) {
  const [shownYear, setShownYear] = useState<"cur" | "prev">("cur");
  const [pinned, setPinned] = useState(month);
  const [shown, setShown] = useState(month);
  const [entered, setEntered] = useState(false);
  const columns = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => { const timer = setTimeout(() => setEntered(true), 1100); return () => clearTimeout(timer); }, []);

  const current = shownYear === "cur";
  const data = current ? thisYear : lastYear;
  const last = current ? month : 11;
  const elapsed = data.reported.slice(0, last + 1);
  const total = elapsed.reduce((a, b) => a + b, 0);
  const average = total / elapsed.length;
  const max = axisMax(Math.max(4, ...thisYear.reported, ...lastYear.reported));
  const at = Math.min(shown, last);
  const value = data.reported[at];
  const before = lastYear.reported[at];
  const name = `${MONTHS[at]} ${current ? year : year - 1}`;

  const nearest = (x: number) => {
    const box = columns.current?.getBoundingClientRect();
    return box?.width ? Math.max(0, Math.min(last, Math.floor(((x - box.left) / box.width) * 12))) : at;
  };
  const onKey = (event: KeyboardEvent, i: number) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: last }[event.key];
    if (next === undefined || next < 0 || next > last) return;
    event.preventDefault();
    setPinned(next); setShown(next);
    buttons.current[next]?.focus();
  };
  const glide = { duration: 0.55, ease: EXPO, delay: entered ? 0 : 0.9 };
  return (
    <>
      <header className="card-head">
        <h2>Tickets by month <InfoDot text="How many problems were reported in each month." /></h2>
        <span className="hint max-sm:order-3 max-sm:w-full">{plural(total, "ticket")} {current ? "so far this year" : `in ${year - 1}`}</span>
        <div className="ml-auto"><Segmented label="Year" items={[{ id: "prev", label: String(year - 1) }, { id: "cur", label: String(year) }]} value={shownYear} onChange={setShownYear} /></div>
      </header>
      <div className="relative pb-7">
        <div className="relative h-[238px] max-sm:h-[210px]">
          <div className="absolute inset-0 flex flex-col justify-between" aria-hidden="true">
            {[4, 3, 2, 1, 0].map((step) => (
              <div key={step} className="relative h-0 pl-9"><i className="block border-t border-[var(--line)]" /><span className="hint absolute -top-2 left-0 w-7 text-right text-[11px]">{(max / 4) * step}</span></div>
            ))}
          </div>
          {total > 0 && (
            <motion.div className="pointer-events-none absolute inset-y-0 left-9 right-0 z-[2]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} aria-hidden="true">
              <motion.div className="absolute inset-x-0 border-t-[1.5px] border-dashed border-[var(--c3)]" initial={false} animate={{ top: `${drop(average, max)}%` }} transition={{ duration: 0.8, ease: EXPO }}>
                <span className={`average ${at > 5 ? "left-0" : "right-0"}`}>avg {average.toFixed(average < 10 ? 1 : 0)}</span>
              </motion.div>
            </motion.div>
          )}
          <div ref={columns} role="group" aria-label={`Tickets by month in ${current ? year : year - 1}. Use the arrow keys to read each month.`} className="absolute inset-y-0 left-9 right-0 grid grid-cols-12"
            onPointerMove={(event) => { if (event.pointerType === "mouse") setShown(nearest(event.clientX)); }}
            onPointerLeave={() => setShown(pinned)}
            onClick={(event) => { const i = nearest(event.clientX); setPinned(i); setShown(i); }}>
            <motion.div className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex w-[calc(100%/12)] justify-center" initial={{ x: 0, opacity: 0 }} animate={{ x: `${at * 100}%`, opacity: 1 }} transition={glide} aria-hidden="true">
              <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                <motion.span className="lens" initial={{ y: "100%" }} animate={{ y: `${drop(value, max)}%` }} transition={glide}>{value > 0 && <i />}</motion.span>
              </span>
            </motion.div>
            {MONTHS.map((label, i) => (
              <button key={label} ref={(element) => { buttons.current[i] = element; }} type="button" disabled={i > last} tabIndex={i === Math.min(pinned, last) ? 0 : -1}
                aria-label={`${label}: ${plural(data.reported[i], "ticket")} reported, ${data.fixed[i]} fixed`}
                onFocus={() => setShown(i)} onBlur={() => setShown(pinned)} onKeyDown={(event) => onKey(event, i)} className="relative flex h-full justify-center rounded-[10px]">
                <span className="relative h-full w-[min(30px,66%)] overflow-hidden rounded-full">
                  <motion.span className="hatch absolute inset-0 rounded-full" initial={{ y: "100%" }} animate={{ y: `${drop(i > last ? 0 : data.reported[i], max)}%` }} transition={{ duration: 0.9, ease: EXPO, delay: (entered ? 0 : 0.3) + i * 0.03 }} />
                </span>
                <span className={`absolute -bottom-[25px] text-[11px] ${i === at ? "font-semibold" : "text-[var(--faint)]"}`}>{label}</span>
              </button>
            ))}
            <motion.div className="pointer-events-none absolute left-0 top-0 z-[3] w-[calc(100%/12)]" initial={{ opacity: 0 }} animate={{ x: `${at * 100}%`, opacity: 1 }} transition={glide} aria-hidden="true">
              <motion.div className="tooltip absolute left-1/2 min-w-[156px]" initial={false} transition={glide}
                animate={{ x: `-${10 + (at / 11) * 80}%`, top: `max(-10px, calc(${(238 * drop(value, max)) / 100}px - 112px))` }}>
                <strong>{name}</strong>
                <dl>
                  <div><dt>Reported</dt><dd>{value}</dd></div>
                  <div><dt>Fixed</dt><dd>{data.fixed[at]}</dd></div>
                  {current && before > 0 && <div><dt>vs last year</dt><dd>{value >= before ? "+" : "−"}{Math.abs(((value - before) / before) * 100).toFixed(0)}%</dd></div>}
                </dl>
              </motion.div>
            </motion.div>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">{name}: {plural(value, "ticket")} reported.</p>
      </div>
    </>
  );
}

export function Heatmap({ grid, tip }: { grid: number[][]; tip: string }) {
  const max = Math.max(...grid.flat());
  const level = (value: number) => (value <= 0 ? 0 : Math.max(1, Math.ceil((value / max) * 4)));
  const [hot, setHot] = useState<{ row: number; column: number; x: number; y: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const show = (row: number, column: number, cell: HTMLElement) => {
    const outer = card.current?.getBoundingClientRect();
    const box = cell.getBoundingClientRect();
    if (outer) setHot({ row, column, x: box.left - outer.left + box.width / 2, y: box.top - outer.top });
  };
  return (
    <div ref={card} className="relative">
      <CardTitle tip={tip} aside={
        <div className="hint ml-auto flex items-center gap-1 text-[11px]" aria-hidden="true">
          0 {[0, 1, 2, 3, 4].map((step) => <i key={step} className="h-3.5 w-3.5 rounded" style={{ background: `var(--heat-${step})` }} />)} {max}
        </div>
      }>When problems are reported</CardTitle>
      <table className="heat" onPointerLeave={() => setHot(null)}>
        <thead><tr><td />{DAYS.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead>
        <tbody>
          {grid.map((cells, row) => (
            <tr key={row}>
              <th scope="row"><span className="max-md:hidden">{DAYPARTS[row][0]}</span><span className="md:hidden">{DAYPARTS[row][1]}</span></th>
              {cells.map((value, column) => (
                <td key={column} onPointerEnter={(event) => show(row, column, event.currentTarget)}>
                  <motion.i className={hot?.row === row && hot.column === column ? "is-hot" : ""} style={{ background: `var(--heat-${level(value)})` }}
                    initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.7, ease: CALM, delay: 0.3 + (row * 7 + column) * 0.02 }} />
                  <span className="sr-only">{value}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <AnimatePresence>
        {hot && (
          <motion.div className="tooltip pointer-events-none absolute left-0 top-0 z-[3] whitespace-nowrap" style={{ translateX: "-50%" }} aria-hidden="true"
            initial={{ opacity: 0, x: hot.x, y: hot.y - 56 }} animate={{ opacity: 1, x: hot.x, y: hot.y - 56 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: CALM }}>
            <strong>{plural(grid[hot.row][hot.column], "ticket")}</strong><br /><span className="opacity-70">{DAYS[hot.column]}, {DAYPARTS[hot.row][0]}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const GAP = 1.4;
/** Parts of a whole. The list beside it carries every name and number, so nothing depends on telling greys apart. */
export function Donut({ title, tip, slices, change = null, empty, ordered }: {
  title: string; tip: string; slices: Slice[]; change?: number | null; empty: string;
  /** The slices run from most to least, so shade them from dark to light. */
  ordered?: boolean;
}) {
  const [focus, setFocus] = useState(-1);
  const shade = (i: number) => (ordered ? `var(--heat-${4 - i})` : `var(--c${i + 1})`);
  const total = slices.reduce((sum, { value }) => sum + value, 0);
  if (!total) return <><CardTitle tip={tip}>{title}</CardTitle><p className="hint">{empty}</p></>;
  const largest = slices.reduce((best, { value }, i) => (value > slices[best].value ? i : best), 0);
  const shown = slices[focus] ?? slices[largest];
  const starts = slices.map((_, i) => (slices.slice(0, i).reduce((sum, { value }) => sum + value, 0) / total) * 100);
  return (
    <>
      <CardTitle tip={tip}>{title}</CardTitle>
      <div className="grid grid-cols-[minmax(0,1fr)_168px] items-center gap-[18px] max-sm:grid-cols-1">
        <div className="min-w-0">
          <p className="figure"><Count value={total} /></p>
          {change !== null && <p className="hint mt-1.5 flex items-center gap-1.5"><Delta change={change} /> vs previous 30 days</p>}
          <ul className="mt-3.5 grid gap-0.5">
            {slices.map(({ label, value }, i) => (
              <li key={label}>
                <button type="button" aria-pressed={focus === i} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)} onFocus={() => setFocus(i)} onBlur={() => setFocus(-1)}
                  className={`-ml-2 flex w-full items-center gap-[9px] rounded-[9px] px-2 py-1.5 transition-[background-color,opacity] hover:bg-[var(--well)] ${focus >= 0 && focus !== i ? "opacity-40" : ""}`}>
                  <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: shade(i) }} />
                  <span className="flex-1 text-left text-[13px] text-[var(--muted)]">{label}</span><b className="text-[13px] font-semibold">{value}</b>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative aspect-square w-[168px] max-sm:row-start-1 max-sm:justify-self-center" aria-hidden="true">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible">
            <circle cx="80" cy="80" r="62" fill="none" stroke="var(--well)" strokeWidth={20} />
            {slices.map(({ label, value }, i) => (
              <motion.circle key={label} cx="80" cy="80" r="62" fill="none" strokeWidth={20} stroke={shade(i)} onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }} style={{ originX: "50%", originY: "50%" }} transition={{ duration: 0.9, ease: IN_OUT, opacity: { duration: 0.3 }, scale: { duration: 0.4 } }}
                animate={{ pathLength: Math.max(0, (value / total) * 100 - (slices.length > 1 ? GAP : 0)) / 100, rotate: -90 + (starts[i] + GAP / 2) * 3.6, opacity: focus < 0 || focus === i ? 1 : 0.32, scale: focus === i ? 1.06 : 1 }} />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[26px] font-semibold leading-[1.1] tracking-[-0.03em]"><Count value={(shown.value / total) * 100} format={(n) => `${Math.round(n)}%`} duration={0.6} /></b>
            <small className="hint">{shown.label}</small>
          </div>
        </div>
      </div>
    </>
  );
}

const PLOT = { width: 720, height: 220 };
/** Reported against fixed. The crosshair snaps to the nearest step, and the arrow keys move it too. */
export function TrendChart({ points }: { points: TrendPoint[] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = axisMax(Math.max(4, ...points.flatMap(({ reported, fixed }) => [reported, fixed])));
  const x = (i: number) => (i / (points.length - 1)) * PLOT.width;
  const y = (value: number) => PLOT.height * (1 - value / max);
  const path = (key: "reported" | "fixed") => points.map((point, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(point[key]).toFixed(1)}`).join(" ");
  const point = at === null ? null : points[at];
  const left = at === null ? 0 : (at / (points.length - 1)) * 100;
  return (
    <>
      <CardTitle aside={<div className="legend"><span><i style={{ background: "var(--c1)" }} />Reported</span><span><i style={{ background: "var(--c4)" }} />Fixed</span></div>}>Reported and fixed</CardTitle>
      <div className="relative ml-9 h-[220px]" role="group" tabIndex={0} aria-label="Tickets reported and fixed over time. Use the arrow keys to read each step."
        onPointerMove={(event) => { const box = event.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(points.length - 1, Math.round(((event.clientX - box.left) / box.width) * (points.length - 1))))); }}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onFocus={() => setAt((i) => i ?? points.length - 1)}
        onKeyDown={(event) => { const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (step) { event.preventDefault(); setAt((i) => Math.max(0, Math.min(points.length - 1, (i ?? points.length - 1) + step))); } }}>
        {[4, 3, 2, 1, 0].map((step) => (
          <div key={step} className="absolute inset-x-0 border-t border-[var(--line)]" style={{ top: `${(1 - step / 4) * 100}%` }} aria-hidden="true"><span className="hint absolute -left-9 -top-2 w-7 text-right text-[11px]">{(max / 4) * step}</span></div>
        ))}
        <svg viewBox={`0 0 ${PLOT.width} ${PLOT.height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <motion.path d={`${path("reported")} L${PLOT.width} ${PLOT.height} L0 ${PLOT.height} Z`} fill="var(--hatch-bg)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} />
          {(["fixed", "reported"] as const).map((key) => (
            <path key={key} d={path(key)} fill="none" strokeWidth={2.2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" stroke={key === "fixed" ? "var(--c4)" : "var(--c1)"} />
          ))}
        </svg>
        {point && (
          <div className="pointer-events-none absolute inset-y-0" style={{ left: `${left}%` }}>
            <i className="absolute inset-y-0 border-l border-[var(--line-2)]" />
            {(["fixed", "reported"] as const).map((key) => <i key={key} className="dot" style={{ top: `${(1 - point[key] / max) * 100}%`, background: key === "fixed" ? "var(--c4)" : "var(--c1)" }} />)}
            <div className="tooltip absolute top-0 min-w-[150px]" style={{ transform: `translateX(${left > 60 ? "calc(-100% - 12px)" : "12px"})` }} role="status">
              <strong>{point.label}</strong>
              <dl><div><dt>Reported</dt><dd>{point.reported}</dd></div><div><dt>Fixed</dt><dd>{point.fixed}</dd></div></dl>
            </div>
          </div>
        )}
      </div>
      <p className="hint ml-9 mt-2 flex justify-between text-[11px]" aria-hidden="true"><span>{points[0].label}</span><span>{points[points.length - 1].label}</span></p>
    </>
  );
}

/** Ranked bars with their numbers beside them. */
export function BarList({ items, of }: { items: (Slice & { href?: string })[]; of?: number }) {
  const max = of ?? Math.max(1, ...items.map(({ value }) => value));
  return (
    <ul className="bars">
      {items.map(({ label, value, href }, i) => (
        <li key={label}>
          <span className="flex justify-between gap-3"><span>{href ? <Link href={href}>{label}</Link> : label}</span><b>{value}{of ? <span className="hint"> · {Math.round((value / Math.max(1, of)) * 100)}%</span> : null}</b></span>
          <span className="bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: max ? value / max : 0 }} transition={{ duration: 0.9, ease: EXPO, delay: 0.1 + i * 0.05 }} /></span>
        </li>
      ))}
    </ul>
  );
}

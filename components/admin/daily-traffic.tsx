"use client";

import { useMemo, useState } from "react";

type Day = { day: string; visitors: number; form: number; call: number; email: number; won: number };
type Key = "visitors" | "avg" | "form" | "call" | "email" | "won";

const SERIES: { key: Key; label: string; color: string }[] = [
  { key: "visitors", label: "Visitors", color: "#85c7f2" },
  { key: "avg", label: "7-day average", color: "#ffffff" },
  { key: "form", label: "Forms sent", color: "#f2a65a" },
  { key: "call", label: "Call taps", color: "#7bd389" },
  { key: "email", label: "Email taps", color: "#c79bf2" },
  { key: "won", label: "Jobs won", color: "#ffd84d" },
];
const EVENTS = ["form", "call", "email"] as const;
const RANGES = [
  { key: 7, label: "1 week" },
  { key: 30, label: "1 month" },
  { key: 90, label: "3 months" },
  { key: 0, label: "All time" },
];

const W = 1000;
const TOP = 8, MAIN = 260;          // visitors area: y from TOP to MAIN
const LANE_TOP = 284, LANE = 352;   // event bars lane

// "Nice" tick step for an axis that tops out at `max`.
function ticks(max: number, count = 4) {
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? mag * 10;
  const out: number[] = [];
  for (let v = 0; v <= max + 1e-9; v += step) out.push(v);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step);
  return out;
}

// Daily visitors (GA4) with lead events and jobs won overlaid. Each series can be
// switched on and off; "spread out quiet days" uses a square-root scale so slow
// days aren't flattened by the busy ones.
export function DailyTraffic({ days: all }: { days: Day[] }) {
  const [range, setRange] = useState(90);
  const [sqrt, setSqrt] = useState(false);
  const [on, setOn] = useState<Record<Key, boolean>>({ visitors: true, avg: true, form: true, call: true, email: true, won: true });
  const [hover, setHover] = useState<number | null>(null);
  const [compare, setCompare] = useState(false);

  const days = useMemo(() => (range ? all.slice(-range) : all), [all, range]);
  const n = days.length;
  // The same-length stretch right before this one (only when the history covers it).
  const prev = useMemo(() => (range && all.length >= range * 2 ? all.slice(-range * 2, -range) : null), [all, range]);
  const cmp = compare && prev != null;
  const avg = useMemo(() => {
    // Average over the full history so the first days of a short range aren't skewed.
    const off = all.length - n;
    return days.map((_, i) => {
      const j = off + i, w = all.slice(Math.max(0, j - 6), j + 1);
      return w.reduce((a, d) => a + d.visitors, 0) / w.length;
    });
  }, [all, days, n]);

  const vMax = Math.max(1, ...days.map((d) => d.visitors), ...(cmp ? prev!.map((d) => d.visitors) : []));
  const yTicks = ticks(vMax);
  const top = yTicks[yTicks.length - 1];
  const f = (v: number) => (sqrt ? Math.sqrt(v / top) : v / top);
  const x = (i: number) => (n <= 1 ? W / 2 : ((i + 0.5) * W) / n);
  const y = (v: number) => MAIN - f(v) * (MAIN - TOP);

  const shownEvents = EVENTS.filter((k) => on[k]);
  const eMax = Math.max(1, ...days.map((d) => shownEvents.reduce((a, k) => a + d[k], 0)));
  const eTop = ticks(eMax, 2).at(-1)!;
  const ey = (v: number) => LANE - (v / eTop) * (LANE - LANE_TOP);
  const bw = Math.max(1, (W / n) * 0.7);

  const line = (vals: number[]) => vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const vLine = line(days.map((d) => d.visitors));
  const fmt = (s: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${s}T00:00:00Z`));

  // X labels: months for long ranges, every Monday for 30 days.
  const xLabels = days
    .map((d, i) => ({ d, i }))
    .filter(({ d }) => range === 7 || (range === 30 ? new Date(`${d.day}T00:00:00Z`).getUTCDay() === 1 : d.day.endsWith("-01")));

  const sum = (k: keyof Omit<Day, "day">, set: Day[] = days) => set.reduce((a, d) => a + d[k], 0);
  const change = (k: keyof Omit<Day, "day">) => {
    if (!cmp) return null;
    const now = sum(k), before = sum(k, prev!);
    if (before === 0) return now === 0 ? "same" : "new";
    const p = Math.round(((now - before) / before) * 100);
    return `${p > 0 ? "+" : ""}${p}%`;
  };
  const shown = hover != null ? days[hover] : null;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
  };

  const pct = (v: number, h: number) => `${(v / h) * 100}%`;
  const H = LANE + 4;

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-extrabold">People on the site, every day</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <div className="flex overflow-hidden rounded-lg border border-neutral-700">
            {RANGES.map((r) => (
              <button key={r.key} onClick={() => setRange(r.key)}
                className={`px-3 py-1.5 ${range === r.key ? "bg-white text-black" : "text-neutral-300 hover:bg-neutral-800"}`}>
                {r.label}
              </button>
            ))}
          </div>
          <button onClick={() => setCompare((c) => !c)} aria-pressed={cmp} disabled={!prev}
            title={prev ? undefined : "Not enough history before this period"}
            className={`rounded-lg border px-3 py-1.5 disabled:opacity-40 ${cmp ? "border-white bg-white text-black" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"}`}>
            Compare to period before
          </button>
          <button onClick={() => setSqrt((s) => !s)} aria-pressed={sqrt}
            className={`rounded-lg border px-3 py-1.5 ${sqrt ? "border-white bg-white text-black" : "border-neutral-700 text-neutral-300 hover:bg-neutral-800"}`}>
            Spread out quiet days
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
        {SERIES.map((s) => {
          const k = s.key === "avg" ? null : s.key;
          const total = k ? sum(k) : null;
          const delta = k ? change(k) : null;
          return (
            <button key={s.key} onClick={() => setOn((o) => ({ ...o, [s.key]: !o[s.key] }))} aria-pressed={on[s.key]}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 ${on[s.key] ? "border-neutral-600 text-white" : "border-neutral-800 text-neutral-500 line-through"}`}>
              <i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: on[s.key] ? s.color : "#444" }} />
              {s.label}
              {total != null && <span className="text-neutral-400">{total.toLocaleString("en-US")}</span>}
              {k && delta && <span className="text-neutral-500">({delta} vs {sum(k, prev!).toLocaleString("en-US")})</span>}
            </button>
          );
        })}
      </div>

      <p className="mt-3 min-h-5 text-sm text-neutral-400" aria-live="polite">
        {shown ? (
          <>
            <b className="text-white">{fmt(shown.day, { weekday: "short", month: "short", day: "numeric" })}</b>
            {" · "}<b className="text-white">{shown.visitors}</b> visitors
            {cmp && <> (vs {prev![hover!].visitors} on {fmt(prev![hover!].day, { month: "short", day: "numeric" })})</>}
            {shown.form > 0 && <> · {shown.form} form{shown.form > 1 ? "s" : ""}</>}
            {shown.call > 0 && <> · {shown.call} call tap{shown.call > 1 ? "s" : ""}</>}
            {shown.email > 0 && <> · {shown.email} email tap{shown.email > 1 ? "s" : ""}</>}
            {shown.won > 0 && <> · <span className="text-[#ffd84d]">{shown.won} job{shown.won > 1 ? "s" : ""} won</span></>}
          </>
        ) : (
          <>Tap or hover any day for its numbers · busiest day {vMax}</>
        )}
      </p>

      <div className="relative mt-2 pl-10">
        {/* Y axis labels (HTML so they don't stretch with the SVG). */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-9 text-right text-[11px] text-neutral-500" style={{ height: 380 }}>
          {yTicks.map((t) => (
            <span key={t} className="absolute right-1 -translate-y-1/2" style={{ top: pct(y(t), H) }}>{t}</span>
          ))}
          {shownEvents.length > 0 && [0, eTop].map((t) => (
            <span key={`e${t}`} className="absolute right-1 -translate-y-1/2" style={{ top: pct(ey(t), H) }}>{t}</span>
          ))}
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height="380" className="block touch-none"
          role="img" aria-label={`Daily visitors, ${fmt(days[0].day, { month: "short", day: "numeric" })} to today: ${sum("visitors")} visitors, ${sum("form")} forms, ${sum("call")} call taps, ${sum("email")} email taps, ${sum("won")} jobs won.`}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
          {yTicks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#333" : "#1f1f1f"} vectorEffect="non-scaling-stroke" />)}
          {xLabels.map(({ i }) => <line key={i} x1={x(i)} x2={x(i)} y1={TOP} y2={LANE} stroke="#1a1a1a" vectorEffect="non-scaling-stroke" />)}

          {on.visitors && <>
            <polygon points={`${x(0)},${MAIN} ${vLine} ${x(n - 1)},${MAIN}`} fill="#85c7f2" opacity="0.12" />
            <polyline points={vLine} fill="none" stroke="#85c7f2" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </>}
          {cmp && on.visitors && <polyline points={line(prev!.map((d) => d.visitors))} fill="none" stroke="#888" strokeWidth="1.5" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
          {on.avg && <polyline points={line(avg)} fill="none" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}

          {on.won && days.map((d, i) => d.won > 0 && (
            <line key={`w${i}`} x1={x(i)} x2={x(i)} y1={TOP} y2={LANE} stroke="#ffd84d" strokeWidth="2" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
          ))}

          {/* Event lane: stacked bars per day. */}
          {shownEvents.length > 0 && <>
            <line x1="0" x2={W} y1={LANE} y2={LANE} stroke="#333" vectorEffect="non-scaling-stroke" />
            {days.map((d, i) => {
              let base = 0;
              return shownEvents.map((k) => {
                if (!d[k]) return null;
                const y0 = ey(base), y1 = ey(base + d[k]);
                base += d[k];
                return <rect key={`${k}${i}`} x={x(i) - bw / 2} width={bw} y={y1} height={y0 - y1} fill={SERIES.find((s) => s.key === k)!.color} />;
              });
            })}
          </>}

          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={LANE} stroke="#fff" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />}
        </svg>

        <div className="relative mt-1 h-4 text-xs text-neutral-500">
          {xLabels.map(({ d, i }) => (
            <span key={d.day} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(x(i) / W) * 100}%` }}>
              {fmt(d.day, range === 7 ? { weekday: "short", day: "numeric" } : range === 30 ? { month: "short", day: "numeric" } : { month: "short" })}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-3 text-xs text-neutral-500">
        Top: visitors per day. Bottom strip: forms, call taps and email taps that day. Gold dashed lines: days Pete marked a job won.
        {cmp && " Gray dashed line: visitors in the period just before, lined up day for day; totals in brackets compare the two."}
        {sqrt && " Square-root scale is on, so the gaps between gridlines are uneven."}
      </p>
    </section>
  );
}

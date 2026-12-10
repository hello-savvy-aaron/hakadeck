"use client";

import { useState } from "react";

// Full-width daily visitors chart (GA4), with a hover/tap readout per day.
export function DailyTraffic({ days }: { days: { day: string; visitors: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const max = Math.max(...days.map((d) => d.visitors), 1);
  const W = 1000, H = 220, top = 10, bottom = 200;
  const x = (i: number) => (i * W) / Math.max(n - 1, 1);
  const y = (v: number) => bottom - (v / max) * (bottom - top);
  const line = days.map((d, i) => `${x(i).toFixed(1)},${y(d.visitors).toFixed(1)}`).join(" ");
  const area = `0,${bottom} ${line} ${W},${bottom}`;
  // 7-day average, so the trend reads through daily noise.
  const avg = days.map((_, i) => {
    const w = days.slice(Math.max(0, i - 6), i + 1);
    return w.reduce((a, d) => a + d.visitors, 0) / w.length;
  });
  const avgLine = avg.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const months = days.map((d, i) => ({ d, i })).filter(({ d }) => d.day.endsWith("-01"));
  const fmt = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(new Date(`${s}T00:00:00Z`));
  const total = days.reduce((a, d) => a + d.visitors, 0);
  const shown = hover != null ? days[hover] : null;

  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
  };

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-950 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <h2 className="font-display text-2xl font-extrabold">People on the site, every day</h2>
        <p className="text-sm text-neutral-400" aria-live="polite">
          {shown
            ? <><b className="text-white">{shown.visitors}</b> visitors on {fmt(shown.day, { weekday: "short", month: "short", day: "numeric" })}</>
            : <>{total.toLocaleString("en-US")} visitors since {fmt(days[0].day, { month: "short", day: "numeric" })} · busiest day {max}</>}
        </p>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height="240" className="mt-4 block touch-none"
        role="img" aria-label={`Daily site visitors since ${days[0].day}; ${total} in total, busiest day ${max}.`}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={bottom - f * (bottom - top)} y2={bottom - f * (bottom - top)} stroke="#222" />)}
        {months.map(({ i }) => <line key={i} x1={x(i)} x2={x(i)} y1={top} y2={bottom} stroke="#1c1c1c" />)}
        <polygon points={area} fill="#85c7f2" opacity="0.12" />
        <polyline points={line} fill="none" stroke="#85c7f2" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <polyline points={avgLine} fill="none" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={top} y2={bottom} stroke="#fff" strokeOpacity="0.5" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="relative mt-1 h-4 text-xs text-neutral-500">
        {months.map(({ d, i }) => (
          <span key={d.day} className="absolute -translate-x-1/2 first:translate-x-0" style={{ left: `${(x(i) / W) * 100}%` }}>
            {fmt(d.day, { month: "short" })}
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-[13px] text-neutral-300">
        <span><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-haka-sky align-middle" />Each day</span>
        <span><i className="mr-1.5 inline-block h-[3px] w-3.5 bg-white align-middle" />7-day average</span>
      </div>
    </section>
  );
}

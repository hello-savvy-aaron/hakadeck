import "server-only";
import { unstable_cache } from "next/cache";
import { ga4Configured, isoWeekMonday, runReport, searchAnalytics } from "@/lib/google/ga4";

// What the dashboard asks GA4 for. Each returns null when GA4 isn't set up or
// Google errors, so the page can show an empty state instead of failing.

/** The GA4 events that mean someone reached out (quote_click and form_start are intent, not contact). */
export const LEAD_EVENTS = ["generate_lead", "call_click", "email_click"];

export type Window = { start: string; end: string }; // GA4 date strings: "28daysAgo", "today", "2024-01-01"

async function safe<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  if (!ga4Configured()) return null;
  try {
    return await fn();
  } catch (err) {
    console.error(`[ga4] ${label}:`, err);
    return null;
  }
}

const leadFilter = {
  filter: { fieldName: "eventName", inListFilter: { values: LEAD_EVENTS } },
};

/** Weekly site visitors and lead events, keyed by Monday (YYYY-MM-DD). */
export const weekly = (w: Window) =>
  safe("weekly", async () => {
    const [users, leads] = await Promise.all([
      runReport({ dateRanges: [{ startDate: w.start, endDate: w.end }], dimensions: [{ name: "isoYearIsoWeek" }], metrics: [{ name: "activeUsers" }], limit: 500 }),
      runReport({ dateRanges: [{ startDate: w.start, endDate: w.end }], dimensions: [{ name: "isoYearIsoWeek" }], metrics: [{ name: "eventCount" }], dimensionFilter: leadFilter, limit: 500 }),
    ]);
    const out = new Map<string, { visitors: number; leadEvents: number }>();
    for (const r of users) out.set(isoWeekMonday(r.dims[0]), { visitors: r.metrics[0], leadEvents: 0 });
    for (const r of leads) {
      const k = isoWeekMonday(r.dims[0]);
      out.set(k, { visitors: out.get(k)?.visitors ?? 0, leadEvents: r.metrics[0] });
    }
    return out;
  });

/** Lead events (calls, forms, email taps) in a window. */
export const leadEvents = (w: Window) =>
  safe("leadEvents", async () => {
    const rows = await runReport({ dateRanges: [{ startDate: w.start, endDate: w.end }], metrics: [{ name: "eventCount" }], dimensionFilter: leadFilter });
    return rows[0]?.metrics[0] ?? 0;
  });

export type Campaign = { name: string; spend: number; clicks: number; leads: number };

/** Google Ads spend, clicks and key events per campaign (Ads is linked to GA4). */
export const adCampaigns = (w: Window) =>
  safe("adCampaigns", async () => {
    const rows = await runReport({
      dateRanges: [{ startDate: w.start, endDate: w.end }],
      dimensions: [{ name: "sessionGoogleAdsCampaignName" }],
      metrics: [{ name: "advertiserAdCost" }, { name: "advertiserAdClicks" }, { name: "keyEvents" }],
    });
    return rows
      .filter((r) => r.metrics[0] > 0 || r.metrics[1] > 0)
      .map((r): Campaign => ({ name: r.dims[0], spend: r.metrics[0], clicks: r.metrics[1], leads: r.metrics[2] }))
      .sort((a, b) => b.spend - a.spend);
  });

/** Weekly ad spend, keyed by Monday. */
export const adWeekly = (w: Window) =>
  safe("adWeekly", async () => {
    // GA4 only serves ad cost alongside an Ads dimension, so ask per campaign and add them up.
    const rows = await runReport({
      dateRanges: [{ startDate: w.start, endDate: w.end }],
      dimensions: [{ name: "isoYearIsoWeek" }, { name: "sessionGoogleAdsCampaignName" }],
      metrics: [{ name: "advertiserAdCost" }],
      limit: 5000,
    });
    const out = new Map<string, number>();
    for (const r of rows) {
      const k = isoWeekMonday(r.dims[0]);
      out.set(k, (out.get(k) ?? 0) + r.metrics[0]);
    }
    return out;
  });

export type DayPoint = { day: string; visitors: number; form: number; call: number; email: number };

/** Site visitors and lead events (form, call tap, email tap) per day since `start` (YYYY-MM-DD), oldest first, missing days as 0. */
const dailyVisitorsRaw = (start: string) =>
  (async () => {
    const range = [{ startDate: start, endDate: "today" }];
    const [rows, ev] = await Promise.all([
      runReport({ dateRanges: range, dimensions: [{ name: "date" }], metrics: [{ name: "activeUsers" }], limit: 1000 }),
      runReport({
        dateRanges: range,
        dimensions: [{ name: "date" }, { name: "eventName" }],
        metrics: [{ name: "eventCount" }],
        dimensionFilter: { filter: { fieldName: "eventName", inListFilter: { values: LEAD_EVENTS } } },
        limit: 5000,
      }),
    ]);
    const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
    const byDay = new Map(rows.map((r) => [iso(r.dims[0]), r.metrics[0]]));
    const evKey: Record<string, "form" | "call" | "email"> = { generate_lead: "form", call_click: "call", email_click: "email" };
    const evDay = new Map<string, number>(ev.map((r) => [`${iso(r.dims[0])}|${evKey[r.dims[1]]}`, r.metrics[0]]));
    const out: DayPoint[] = [];
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(new Date());
    for (let d = new Date(`${start}T00:00:00Z`); ; d = new Date(d.getTime() + 86_400_000)) {
      const k = d.toISOString().slice(0, 10);
      if (k > today) break;
      const e = (t: string) => evDay.get(`${k}|${t}`) ?? 0;
      out.push({ day: k, visitors: byDay.get(k) ?? 0, form: e("form"), call: e("call"), email: e("email") });
    }
    return out;
  })();

// GA4 can take 30 s on long daily reports, so these long-range answers are kept
// for an hour across requests. Errors throw past the cache, so a failure is never stored.
const dailyCached = unstable_cache(dailyVisitorsRaw, ["ga4-daily-v2"], { revalidate: 3600 });
export const dailyVisitors = (start: string) => safe("dailyVisitors", () => dailyCached(start));

export type EventSeries = { first: string | null; total: number; weeks: { week: string; n: number }[] };

/**
 * Weekly counts of each GA4 event since `start`, each series starting at the
 * week of its first recorded event (so a tag added in August doesn't show a flat June).
 */
const eventsByWeekRaw = (start: string, events: string[]) =>
  (async () => {
    const rows = await runReport({
      dateRanges: [{ startDate: start, endDate: "today" }],
      dimensions: [{ name: "isoYearIsoWeek" }, { name: "eventName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: { filter: { fieldName: "eventName", inListFilter: { values: events } } },
      limit: 5000,
    });
    // Every Monday from the start's week to this week.
    const mondays: string[] = [];
    const s = new Date(`${start}T00:00:00Z`);
    for (let d = new Date(s.getTime() - ((s.getUTCDay() + 6) % 7) * 86_400_000); d <= new Date(); d = new Date(d.getTime() + 7 * 86_400_000)) {
      mondays.push(d.toISOString().slice(0, 10));
    }
    const out: Record<string, EventSeries> = {};
    for (const e of events) {
      const counts = new Map<string, number>();
      for (const r of rows) if (r.dims[1] === e) counts.set(isoWeekMonday(r.dims[0]), (counts.get(isoWeekMonday(r.dims[0])) ?? 0) + r.metrics[0]);
      const firstIdx = mondays.findIndex((m) => (counts.get(m) ?? 0) > 0);
      const weeks = firstIdx < 0 ? [] : mondays.slice(firstIdx).map((m) => ({ week: m, n: counts.get(m) ?? 0 }));
      out[e] = { first: weeks[0]?.week ?? null, total: weeks.reduce((a, w) => a + w.n, 0), weeks };
    }
    return out;
  })();

const eventsCached = unstable_cache(eventsByWeekRaw, ["ga4-events-by-week"], { revalidate: 3600 });
export const eventsByWeek = (start: string, events: string[]) => safe("eventsByWeek", () => eventsCached(start, events));

/** GA4-style window ("27daysAgo"/"today"/"2024-01-01") → YYYY-MM-DD for Search Console. */
function gscDate(d: string): string {
  const m = /^(\d+)daysAgo$/.exec(d);
  const t = d === "today" ? new Date() : m ? new Date(Date.now() - Number(m[1]) * 86_400_000) : new Date(d);
  // Search Console keeps about 16 months.
  const floor = new Date(Date.now() - 480 * 86_400_000);
  return (t < floor ? floor : t).toISOString().slice(0, 10);
}

/** Google search clicks/impressions, weekly clicks, and top queries. Null if Search Console isn't reachable. */
export const googleSearch = (w: Window) =>
  safe("googleSearch", async () => {
    const range = { startDate: gscDate(w.start), endDate: gscDate(w.end), type: "web" };
    const [totals, days, queries] = await Promise.all([
      searchAnalytics({ ...range }),
      searchAnalytics({ ...range, dimensions: ["date"], rowLimit: 1000 }),
      searchAnalytics({ ...range, dimensions: ["query"], rowLimit: 8 }),
    ]);
    const t = totals[0] ?? { clicks: 0, impressions: 0, position: 0 };
    return {
      clicks: t.clicks,
      impressions: t.impressions,
      position: t.position,
      days: days.map((r) => ({ date: r.keys[0], clicks: r.clicks })),
      queries: queries.map((r) => ({ q: r.keys[0], clicks: r.clicks, impressions: r.impressions })),
    };
  });

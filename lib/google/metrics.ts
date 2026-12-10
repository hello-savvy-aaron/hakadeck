import "server-only";
import { ga4Configured, isoWeekMonday, runReport } from "@/lib/google/ga4";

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

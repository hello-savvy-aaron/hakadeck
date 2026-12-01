// Plain-words helpers for the leads screen. Shared by server and client code.

export const STATUSES = ["new", "called", "quoting", "won", "lost"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  new: "New",
  called: "Called",
  quoting: "Quoting",
  won: "Won",
  lost: "Lost",
};

export const LOST_REASONS = ["Price", "Timing", "No answer", "Not our work", "Went elsewhere"] as const;

// Same list the contact form offers (lib/contact-schema.ts REFERRAL_SOURCES), plus
// the ways a hand-added lead usually arrives.
export const MANUAL_SOURCES = [
  "Phone call",
  "Referral",
  "Repeat customer",
  "Google Search",
  "Instagram",
  "Nextdoor",
  "Angi",
  "Yelp",
  "Houzz",
  "Yard sign",
  "Other",
] as const;

export type LeadRow = {
  id: number;
  created_at: Date;
  kind: "contact" | "guide" | "call" | "manual";
  name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  project: string | null;
  message: string | null;
  their_source: string | null;
  source: string | null;
  page: string | null;
  photo_count: number;
  status: Status;
  won_amount: number | null;
  lost_reason: string | null;
  note: string | null;
  emailed: boolean;
};

/** "Google search (organic)" → "Google search"; the long tracking lines → a short tag. */
export function shortSource(source: string | null): string | null {
  if (!source) return null;
  if (source.startsWith("Unknown")) return null;
  if (source.startsWith("Direct")) return "Direct";
  if (source.startsWith("Referred from ")) return source.slice("Referred from ".length);
  return source.split(" — ")[0].replace(/\s*\(.*\)$/, "");
}

/** "Denver, CO, US" style geo → "Denver". */
export const shortCity = (city: string | null) => city?.split(",")[0]?.trim() || null;

/** "just now", "2h ago", "Yesterday", "Tue", "Nov 3" — Denver time. */
export function when(d: Date, now = new Date()): string {
  const mins = Math.round((now.getTime() - d.getTime()) / 60_000);
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 12) return `${Math.round(mins / 60)}h ago`;
  const tz = "America/Denver";
  const day = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(x);
  const yesterday = new Date(now.getTime() - 86_400_000);
  if (day(d) === day(now)) return `${Math.round(mins / 60)}h ago`;
  if (day(d) === day(yesterday)) return "Yesterday";
  if (mins < 60 * 24 * 6) return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d);
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
export const smsHref = (phone: string) => `sms:${phone.replace(/[^\d+]/g, "")}`;

export const money = (n: number) =>
  n >= 1000 ? `$${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k` : `$${n}`;

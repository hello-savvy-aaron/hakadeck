"use client";

import { useOptimistic, useTransition } from "react";
import { markCalled, setStatus } from "@/app/admin/(in)/actions";
import { STATUSES, STATUS_LABEL, shortCity, shortSource, smsHref, telHref, when, type LeadRow, type Status } from "@/lib/admin/lead-view";

export type TableLead = LeadRow & { updated_at: Date | string | null; repeats: number; first_seen: Date | string };

const ROUTE: Record<LeadRow["kind"], string> = { contact: "Quote form", manual: "Added by hand", call: "Call tap", guide: "Guide sign-up" };
const DOT: Record<Status, string> = { new: "bg-haka-sky", called: "bg-white", quoting: "bg-neutral-500", won: "bg-haka-teal", lost: "bg-neutral-700" };
// Desktop columns: came in · who · how we got them · history · status · actions.
const COLS = "md:grid-cols-[8.5rem_minmax(0,1.4fr)_minmax(0,1.2fr)_7.5rem_8rem_12.5rem]";
const TZ = "America/Denver";

const dateTime = (d: Date) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
const shortDate = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric" }).format(d);
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

/** "Waiting 2 days" for new leads (red past a day), otherwise just how long ago. */
function waiting(created: Date, status: Status, now: Date) {
  const hrs = (now.getTime() - created.getTime()) / 3_600_000;
  if (status !== "new") return { text: when(created, now), tone: "text-neutral-500" };
  const text = hrs < 1 ? "Waiting <1 hr" : hrs < 24 ? `Waiting ${Math.round(hrs)} hr` : `Waiting ${Math.round(hrs / 24)} day${Math.round(hrs / 24) === 1 ? "" : "s"}`;
  return { text, tone: hrs >= 24 ? "text-red-400 font-semibold" : hrs >= 4 ? "text-[#e0b400]" : "text-neutral-400" };
}

function Row({ lead, now }: { lead: TableLead; now: Date }) {
  const [pending, start] = useTransition();
  const [status, setOptimistic] = useOptimistic(lead.status);
  const created = new Date(lead.created_at);
  const wait = waiting(created, status, now);
  const city = shortCity(lead.city);
  const tracked = shortSource(lead.source);
  // "Rebuilt from email" and "Added by hand" say nothing about where the person came from.
  const source = tracked && !/^(Rebuilt|Added by hand)/.test(tracked) ? tracked : null;
  const page = lead.page && lead.page !== "/" ? lead.page : null;
  const times = lead.repeats + 1;

  const move = (s: Status) => start(async () => { setOptimistic(s); await setStatus(lead.id, s); });
  const onCall = () => { if (status === "new") start(async () => { setOptimistic("called"); await markCalled(lead.id); }); };

  return (
    <li className={`grid gap-x-5 gap-y-2 border-b border-neutral-800 px-4 py-4 last:border-b-0 sm:px-5 md:items-center ${COLS} ${pending ? "opacity-70" : ""}`}>
      {/* Came in */}
      <div className="flex items-baseline gap-2 md:block">
        <p className="text-sm font-semibold text-neutral-200"><span className={`mr-2 inline-block size-2 rounded-full align-middle ${DOT[status]}`} aria-hidden />{dateTime(created)}</p>
        <p className={`text-[13px] md:mt-0.5 md:pl-4 ${wait.tone}`}>{wait.text}</p>
      </div>

      {/* Who and what */}
      <div className="min-w-0">
        <p className="truncate font-semibold">
          {lead.name || lead.email || "No name"}
          {city && <span className="font-medium text-neutral-400"> · {city}</span>}
        </p>
        <p className="truncate text-sm text-neutral-300" title={lead.message ?? undefined}>{lead.project || lead.message || "No project details"}</p>
        {lead.project && lead.message && <p className="truncate text-[13px] text-neutral-500" title={lead.message}>“{lead.message}”</p>}
      </div>

      {/* How we got them */}
      <div className="min-w-0 text-sm">
        <p className="font-medium">{ROUTE[lead.kind]}{lead.photo_count > 0 && <span className="text-neutral-400"> · {lead.photo_count} photo{lead.photo_count > 1 ? "s" : ""}</span>}</p>
        <p className="truncate text-[13px] text-neutral-400">
          {[source, lead.their_source && `said “${lead.their_source}”`].filter(Boolean).join(" · ") || "Source unknown"}
        </p>
        {page && <p className="truncate text-[13px] text-neutral-500" title={page}>from {page}</p>}
      </div>

      {/* History with us */}
      <div className="text-sm">
        <p className={times > 1 ? "font-semibold text-haka-sky" : "text-neutral-300"}>{times === 1 ? "First time" : `${ordinal(times)} time`}</p>
        <p className="text-[13px] text-neutral-500">{times > 1 ? `first ${shortDate(new Date(lead.first_seen))}` : "no earlier contact"}</p>
      </div>

      {/* Status */}
      <div>
        <label className="sr-only" htmlFor={`st-${lead.id}`}>Status for {lead.name ?? "this lead"}</label>
        <select id={`st-${lead.id}`} value={status} onChange={(e) => move(e.target.value as Status)}
          className="h-10 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-2.5 text-sm font-semibold text-white">
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        {lead.updated_at && status !== "new" && <p className="mt-1 text-[12px] text-neutral-500">updated {when(new Date(lead.updated_at), now)}</p>}
      </div>

      {/* Reach them */}
      <div className="flex gap-2 md:justify-end">
        {lead.phone && <a href={telHref(lead.phone)} onClick={onCall} className="flex h-10 flex-1 items-center justify-center rounded-lg bg-white px-4 font-bold text-black md:flex-none">Call</a>}
        {lead.phone && <a href={smsHref(lead.phone)} className="flex h-10 flex-1 items-center justify-center rounded-lg border border-neutral-600 px-3.5 font-semibold md:flex-none">Text</a>}
        {lead.email && (
          <a href={`mailto:${lead.email}`} className={`flex h-10 flex-1 items-center justify-center rounded-lg px-3.5 font-semibold md:flex-none ${lead.phone ? "border border-neutral-600" : "bg-white text-black"}`}>Email</a>
        )}
      </div>
    </li>
  );
}

export function LeadTable({ leads, now }: { leads: TableLead[]; now: string }) {
  const at = new Date(now);
  return (
    <div>
      <div className={`hidden gap-x-5 border-b border-neutral-800 px-5 py-2.5 text-xs font-medium tracking-wide text-neutral-500 uppercase md:grid ${COLS}`}>
        <span>Came in</span><span>Who &amp; what</span><span>How we got them</span><span>History</span><span>Status</span><span className="text-right">Reach them</span>
      </div>
      <ul>{leads.map((l) => <Row key={l.id} lead={l} now={at} />)}</ul>
    </div>
  );
}

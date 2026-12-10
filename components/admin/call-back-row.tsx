"use client";

import { useOptimistic, useTransition } from "react";
import { markCalled, setStatus } from "@/app/admin/(in)/actions";
import { STATUSES, STATUS_LABEL, shortCity, shortSource, smsHref, telHref, when, type LeadRow, type Status } from "@/lib/admin/lead-view";

const DOT: Record<Status, string> = { new: "bg-haka-sky", called: "bg-white", quoting: "bg-neutral-500", won: "bg-haka-teal", lost: "bg-neutral-700" };

// One lead on the dark dashboard: who, what, and Call / Text / status.
// Won-with-amount and Lost-with-reason live on the full leads screen; here status just moves.
export function CallBackRow({ lead, now }: { lead: LeadRow; now: string }) {
  const [pending, start] = useTransition();
  const [status, setOptimistic] = useOptimistic(lead.status);
  const city = shortCity(lead.city);
  const found = lead.their_source || shortSource(lead.source);

  const move = (s: Status) => start(async () => { setOptimistic(s); await setStatus(lead.id, s); });
  const onCall = () => { if (status === "new") start(async () => { setOptimistic("called"); await markCalled(lead.id); }); };

  return (
    <li className={`flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-neutral-800 px-4 py-4 sm:px-5 ${pending ? "opacity-70" : ""}`}>
      <span className={`size-2.5 shrink-0 rounded-full ${DOT[status]}`} aria-hidden />
      <div className="min-w-0 flex-[1_1_240px]">
        <p className="font-semibold">
          {lead.name || lead.email || "No name"}
          {city && <span className="font-medium text-neutral-300"> · {city}</span>}
        </p>
        <p className="mt-0.5 text-sm text-neutral-300">{lead.project || lead.message || "No project details"}</p>
        <p className="mt-0.5 text-[13px] text-neutral-400">
          {when(new Date(lead.created_at), new Date(now))}{found && ` · Found you: ${found}`}
        </p>
      </div>
      <div className="flex gap-2">
        {lead.phone ? (
          <>
            <a href={telHref(lead.phone)} onClick={onCall} className="flex h-11 items-center rounded-lg bg-white px-4 font-bold text-black">Call</a>
            <a href={smsHref(lead.phone)} className="flex h-11 items-center rounded-lg border border-neutral-600 px-4 font-semibold">Text</a>
          </>
        ) : lead.email ? (
          <a href={`mailto:${lead.email}`} className="flex h-11 items-center rounded-lg bg-white px-4 font-bold text-black">Email</a>
        ) : null}
        <label className="sr-only" htmlFor={`st-${lead.id}`}>Status for {lead.name ?? "this lead"}</label>
        <select id={`st-${lead.id}`} value={status} onChange={(e) => move(e.target.value as Status)}
          className="h-11 min-w-26 rounded-lg border border-neutral-700 bg-neutral-900 px-3 text-sm font-semibold text-white">
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </div>
    </li>
  );
}

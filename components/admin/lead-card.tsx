"use client";

import { useOptimistic, useState, useTransition } from "react";
import { markCalled, markLost, markWon, saveNote, setStatus } from "@/app/admin/(in)/actions";
import {
  LOST_REASONS,
  STATUSES,
  STATUS_LABEL,
  money,
  shortCity,
  shortSource,
  smsHref,
  telHref,
  when,
  type LeadRow,
  type Status,
} from "@/lib/admin/lead-view";

const BADGE: Record<Status, string> = {
  new: "bg-haka-sky text-black",
  called: "border border-black text-black",
  quoting: "border border-black text-black",
  won: "bg-haka-teal text-white",
  lost: "bg-neutral-200 text-neutral-600",
};

const action = "flex h-12 flex-1 items-center justify-center rounded-lg text-base font-semibold";

export function LeadCard({ lead, now }: { lead: LeadRow; now: string }) {
  const [pending, start] = useTransition();
  const [status, setOptimistic] = useOptimistic(lead.status);
  const [picker, setPicker] = useState<"won" | "lost" | null>(null);
  const [amount, setAmount] = useState(lead.won_amount ? String(lead.won_amount) : "");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(lead.note ?? "");

  const isTap = lead.kind === "call";
  const isGuide = lead.kind === "guide";
  // Call taps and guide sign-ups: nobody to call back, so just "Got it".
  const glance = isTap || isGuide;
  const city = shortCity(lead.city);
  const tag = shortSource(lead.source);
  const title = isTap ? "Someone tapped Call" : lead.name || lead.email || "No name";

  const move = (s: Status) => {
    if (s === "won" || s === "lost") return setPicker(picker === s ? null : s);
    setPicker(null);
    start(async () => {
      setOptimistic(s);
      await setStatus(lead.id, s);
    });
  };

  const won = () =>
    start(async () => {
      setOptimistic("won");
      setPicker(null);
      const n = Number(amount.replace(/[^\d]/g, ""));
      await markWon(lead.id, amount ? n : null);
    });

  const lost = (reason: string) =>
    start(async () => {
      setOptimistic("lost");
      setPicker(null);
      await markLost(lead.id, reason);
    });

  // Calling a new lead marks it Called, without holding up the phone app.
  const onCall = () => {
    if (status === "new") start(async () => {
      setOptimistic("called");
      await markCalled(lead.id);
    });
  };

  return (
    <li className={`rounded-xl border p-4 ${status === "new" && !glance ? "border-black" : "border-neutral-300"} ${glance ? "bg-neutral-50" : ""} ${pending ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-lg leading-tight font-semibold ${isTap || isGuide ? "text-neutral-700" : ""}`}>
            {title}
            {city && <span className="font-normal text-neutral-500"> · {city}</span>}
          </p>
          <p className="mt-0.5 text-sm text-neutral-600">
            {isTap ? `From ${lead.page ?? "the site"}. Match it to the call you got.` : lead.project || (isGuide ? "Guide sign-up" : "No project details")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${BADGE[status]}`}>
            {glance ? (status === "new" ? (isTap ? "Call tap" : "Sign-up") : "Seen") : STATUS_LABEL[status]}
            {status === "won" && lead.won_amount ? ` · ${money(lead.won_amount)}` : ""}
          </span>
          <span className="text-xs text-neutral-500">{when(new Date(lead.created_at), new Date(now))}</span>
        </div>
      </div>

      {lead.message && !open && <p className="mt-2 line-clamp-2 text-sm">“{lead.message}”</p>}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {tag && <span className="rounded-full bg-haka-sky/30 px-2 py-0.5 font-medium">{tag}</span>}
        {lead.their_source && <span className="text-neutral-500">Said: {lead.their_source}</span>}
        {lead.photo_count > 0 && <span className="text-neutral-500">· {lead.photo_count} photo{lead.photo_count > 1 ? "s" : ""} in email</span>}
        {status === "lost" && lead.lost_reason && <span className="text-neutral-500">· Lost: {lead.lost_reason}</span>}
      </div>

      {(lead.phone || lead.email) && (
        <div className="mt-3 flex gap-2">
          {lead.phone && (
            <a href={telHref(lead.phone)} onClick={onCall} className={`${action} bg-black text-white`}>Call</a>
          )}
          {lead.phone && <a href={smsHref(lead.phone)} className={`${action} border border-black`}>Text</a>}
          {lead.email && (
            <a href={`mailto:${lead.email}`} className={`${action} border border-black ${lead.phone ? "max-w-24" : ""}`}>Email</a>
          )}
        </div>
      )}

      {glance ? (
        status === "new" && (
          <button onClick={() => move("called")} className="mt-3 h-12 w-full rounded-lg bg-neutral-100 font-semibold">
            Got it
          </button>
        )
      ) : (
      <div className="mt-3 grid grid-cols-5 gap-1" role="group" aria-label="Status">
        {STATUSES.map((s) => (
          <button key={s} onClick={() => move(s)} aria-pressed={status === s}
            className={`h-11 rounded-md text-sm ${status === s ? "bg-black font-semibold text-white" : "bg-neutral-100 text-neutral-700"}`}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      )}

      {picker === "won" && (
        <form onSubmit={(e) => { e.preventDefault(); won(); }} className="mt-2 flex gap-2">
          <label className="sr-only" htmlFor={`amt-${lead.id}`}>Job amount</label>
          <div className="flex h-12 flex-1 items-center rounded-lg border border-black px-3 focus-within:ring-2 focus-within:ring-haka-sky">
            <span className="text-neutral-500">$</span>
            <input id={`amt-${lead.id}`} inputMode="numeric" autoFocus value={amount} placeholder="Job amount (optional)"
              onChange={(e) => setAmount(e.target.value)} className="h-full w-full bg-transparent pl-1 text-base outline-none" />
          </div>
          <button className="h-12 rounded-lg bg-haka-teal px-5 font-semibold text-white">Won</button>
        </form>
      )}

      {picker === "lost" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {LOST_REASONS.map((r) => (
            <button key={r} onClick={() => lost(r)} className="h-11 rounded-full border border-black px-4 text-sm">{r}</button>
          ))}
        </div>
      )}

      <button onClick={() => setOpen(!open)} className="mt-2 h-10 text-sm text-neutral-500 underline" aria-expanded={open}>
        {open ? "Less" : "More"}
      </button>

      {open && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 text-sm">
          {lead.message && <p className="whitespace-pre-wrap">“{lead.message}”</p>}
          <dl className="grid grid-cols-[6rem_1fr] gap-x-2 gap-y-1">
            {lead.phone && (<><dt className="text-neutral-500">Phone</dt><dd>{lead.phone}</dd></>)}
            {lead.email && (<><dt className="text-neutral-500">Email</dt><dd className="break-all">{lead.email}</dd></>)}
            {lead.city && (<><dt className="text-neutral-500">Near</dt><dd>{lead.city}</dd></>)}
            {lead.source && (<><dt className="text-neutral-500">Tracking</dt><dd>{lead.source}</dd></>)}
            {lead.page && (<><dt className="text-neutral-500">{isTap ? "Tapped on" : "Landed on"}</dt><dd className="break-all">{lead.page}</dd></>)}
            <dt className="text-neutral-500">Came in</dt>
            <dd>{new Intl.DateTimeFormat("en-US", { timeZone: "America/Denver", dateStyle: "medium", timeStyle: "short" }).format(new Date(lead.created_at))}</dd>
          </dl>
          <label className="block pt-1 text-neutral-500" htmlFor={`note-${lead.id}`}>Your note</label>
          <textarea id={`note-${lead.id}`} value={note} onChange={(e) => setNote(e.target.value)} rows={3}
            onBlur={() => note !== (lead.note ?? "") && start(() => saveNote(lead.id, note))}
            placeholder="Gate code, budget, best time to call…"
            className="w-full rounded-lg border border-neutral-300 p-3 text-base outline-none focus:border-black" />
        </div>
      )}
    </li>
  );
}

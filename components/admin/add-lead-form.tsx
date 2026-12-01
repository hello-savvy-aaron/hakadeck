"use client";

import { useActionState } from "react";
import { addLead, type AddLeadState } from "@/app/admin/(in)/actions";
import { MANUAL_SOURCES } from "@/lib/admin/lead-view";

const field = "h-12 w-full rounded-lg border border-black px-3 text-base outline-none focus:ring-2 focus:ring-haka-sky";
const label = "mb-1 block text-sm font-medium";

export function AddLeadForm() {
  const [state, submit, pending] = useActionState<AddLeadState, FormData>(addLead, undefined);
  const v = state?.values ?? {};
  // A new key after each failed try remounts the form with what was typed.
  return (
    <form key={state?.tries ?? 0} action={submit} className="space-y-4">
      <div>
        <label className={label} htmlFor="name">Name</label>
        <input id="name" name="name" defaultValue={v.name} required autoComplete="off" autoCapitalize="words" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="phone">Phone</label>
        <input id="phone" name="phone" defaultValue={v.phone} type="tel" inputMode="tel" autoComplete="off" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="email">Email <span className="font-normal text-neutral-500">(optional)</span></label>
        <input id="email" name="email" defaultValue={v.email} type="email" inputMode="email" autoComplete="off" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="city">Town <span className="font-normal text-neutral-500">(optional)</span></label>
        <input id="city" name="city" defaultValue={v.city} autoCapitalize="words" placeholder="Parker" className={field} />
      </div>
      <div>
        <label className={label} htmlFor="project">What&rsquo;s the job? <span className="font-normal text-neutral-500">(optional)</span></label>
        <input id="project" name="project" defaultValue={v.project} placeholder="New deck, ~300 sq ft" className={field} />
      </div>
      <fieldset>
        <legend className={label}>How did they find you?</legend>
        <div className="flex flex-wrap gap-2">
          {MANUAL_SOURCES.map((s, i) => (
            <label key={s} className="cursor-pointer">
              <input type="radio" name="theirSource" value={s} defaultChecked={v.theirSource ? v.theirSource === s : i === 0} className="peer sr-only" />
              <span className="flex h-11 items-center rounded-full border border-black px-4 text-sm peer-checked:bg-black peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-haka-sky">
                {s}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className={label} htmlFor="note">Note <span className="font-normal text-neutral-500">(optional)</span></label>
        <textarea id="note" name="note" defaultValue={v.note} rows={3} className="w-full rounded-lg border border-black p-3 text-base outline-none focus:ring-2 focus:ring-haka-sky" />
      </div>
      {state?.error && <p role="alert" className="border-l-4 border-red-600 pl-3 text-sm">{state.error}</p>}
      <button disabled={pending} className="h-14 w-full rounded-lg bg-black text-lg font-semibold text-white disabled:opacity-50">
        {pending ? "Saving…" : "Save lead"}
      </button>
    </form>
  );
}

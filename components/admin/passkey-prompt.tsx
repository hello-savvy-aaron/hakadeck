"use client";

import { useEffect, useState } from "react";
import { platformAuthenticatorIsAvailable } from "@simplewebauthn/browser";
import { PASSKEY_FLAG, PASSKEY_SKIP, addPasskey, flag, wasCancelled } from "@/components/admin/passkey-client";

// After an email sign-in on a phone or laptop that can do Face ID / Touch ID,
// offer it once, so the email step isn't needed next time.
export function PasskeyPrompt() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (flag.get(PASSKEY_FLAG) || flag.get(PASSKEY_SKIP)) return;
    platformAuthenticatorIsAvailable().then(setShow).catch(() => {});
  }, []);

  if (!show) return null;

  async function add() {
    setBusy(true);
    setMsg(null);
    try {
      await addPasskey();
      setMsg("Done. Next time, just use Face ID.");
      setTimeout(() => setShow(false), 2500);
    } catch (e) {
      if (!wasCancelled(e)) setMsg(e instanceof Error ? e.message : "Couldn't add Face ID.");
    }
    setBusy(false);
  }

  return (
    <div className="mb-6 rounded-xl border-2 border-black p-4">
      <p className="font-semibold">Skip the email next time?</p>
      <p className="mt-1 text-sm text-neutral-600">Turn on Face ID for this device and sign in with a glance.</p>
      <div className="mt-3 flex gap-2">
        <button onClick={add} disabled={busy} className="h-12 flex-1 rounded-lg bg-black font-semibold text-white disabled:opacity-50">
          Turn on Face ID
        </button>
        <button onClick={() => { flag.set(PASSKEY_SKIP); setShow(false); }} className="h-12 px-4 text-sm text-neutral-500">
          Not now
        </button>
      </div>
      {msg && <p className="mt-2 text-sm text-haka-pine">{msg}</p>}
    </div>
  );
}

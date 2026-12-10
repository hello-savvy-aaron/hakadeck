"use client";

import { useState, useSyncExternalStore } from "react";
import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { PASSKEY_FLAG, flag, signInWithPasskey, wasCancelled } from "@/components/admin/passkey-client";

const noSubscribe = () => () => {};
const btn ="h-12 w-full rounded-lg font-semibold transition disabled:opacity-50";
const input = "h-12 w-full rounded-lg border border-black px-3 text-base outline-none focus:ring-2 focus:ring-haka-sky";

// Face ID first when this phone has used it before; email code otherwise.
export function LoginForm() {
  // Browser-only facts; the server render assumes neither.
  const canPasskey = useSyncExternalStore(noSubscribe, browserSupportsWebAuthn, () => false);
  const hasPasskey = useSyncExternalStore(noSubscribe, () => flag.get(PASSKEY_FLAG), () => false);
  const [useEmail, setUseEmail] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = () => window.location.assign("/admin");

  async function faceId() {
    setBusy(true);
    setError(null);
    try {
      await signInWithPasskey();
      go();
    } catch (e) {
      if (!wasCancelled(e)) setError(e instanceof Error ? e.message : "Face ID didn't work.");
      setBusy(false);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return setError((await res.json().catch(() => ({}))).error || "Couldn't send a code.");
      setStep("code");
    } catch {
      // A blocked or dropped request used to leave the button on "Sending…" forever.
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return go();
      setError((await res.json().catch(() => ({}))).error || "That code didn't work.");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  const showFaceFirst = canPasskey && hasPasskey && !useEmail;

  return (
    <div className="space-y-4">
      {showFaceFirst ? (
        <>
          <button onClick={faceId} disabled={busy} className={`${btn} bg-black text-white`}>
            Sign in with Face ID
          </button>
          <button onClick={() => setUseEmail(true)} className="h-12 w-full text-sm text-neutral-500 underline">
            Use my email instead
          </button>
        </>
      ) : step === "email" ? (
        <form onSubmit={send} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" required value={email}
            onChange={(e) => setEmail(e.target.value)} className={input} placeholder="you@hakadecks.com" />
          <button disabled={busy} className={`${btn} bg-black text-white`}>
            {busy ? "Sending…" : "Email me a code"}
          </button>
          {canPasskey && (
            <button type="button" onClick={faceId} disabled={busy} className={`${btn} border border-black`}>
              Sign in with Face ID
            </button>
          )}
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <p className="text-sm">
            We sent a 6-digit code to <strong>{email}</strong>. It works for 10 minutes.
          </p>
          <label className="block text-sm font-medium" htmlFor="code">Code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} required
            autoFocus value={code} onChange={(e) => setCode(e.target.value)}
            className={`${input} text-center font-mono text-2xl tracking-[0.4em]`} />
          <button disabled={busy} className={`${btn} bg-black text-white`}>
            {busy ? "Checking…" : "Sign in"}
          </button>
          <button type="button" onClick={() => { setStep("email"); setCode(""); }} className="h-12 w-full text-sm text-neutral-500 underline">
            Send a new code
          </button>
        </form>
      )}
      {error && <p className="border-l-4 border-red-600 pl-3 text-sm" role="alert">{error}</p>}
    </div>
  );
}

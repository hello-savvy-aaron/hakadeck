"use client";

import { startAuthentication, startRegistration } from "@simplewebauthn/browser";

// This browser has a saved passkey (set after Face ID is added or used here).
export const PASSKEY_FLAG = "haka-admin-passkey";
// Pete said "Not now" to the Face ID offer on this browser.
export const PASSKEY_SKIP = "haka-admin-passkey-skip";

export const flag = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k) === "1";
    } catch {
      return false;
    }
  },
  set: (k: string) => {
    try {
      localStorage.setItem(k, "1");
    } catch {}
  },
};

async function post(body: unknown) {
  const res = await fetch("/api/admin/auth/passkey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Face ID didn't work.");
  return data;
}

/** Sign in with Face ID. Throws a plain-words error. */
export async function signInWithPasskey(): Promise<void> {
  const optionsJSON = await post({ step: "login-options" });
  const response = await startAuthentication({ optionsJSON });
  await post({ step: "login", response });
  flag.set(PASSKEY_FLAG);
}

/** Add Face ID for this device (signed in). */
export async function addPasskey(): Promise<void> {
  const optionsJSON = await post({ step: "register-options" });
  const response = await startRegistration({ optionsJSON });
  const label = /iPhone/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : /Mac/.test(navigator.userAgent) ? "Mac" : "Device";
  await post({ step: "register", response, label });
  flag.set(PASSKEY_FLAG);
}

/** A cancelled Face ID sheet isn't an error worth showing. */
export const wasCancelled = (e: unknown) => e instanceof Error && e.name === "NotAllowedError";

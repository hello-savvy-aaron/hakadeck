import { NextResponse } from "next/server";
import { currentAdmin, startSession } from "@/lib/admin/auth";
import {
  authenticationOptions,
  finishAuthentication,
  finishRegistration,
  registrationOptions,
} from "@/lib/admin/passkeys";

// Face ID. Sign-in steps need no session; adding a passkey needs one.
//   { step: "login-options" }               → options for the phone
//   { step: "login", response }             → signs in
//   { step: "register-options" }            → options (signed in)
//   { step: "register", response, label }   → saves this device's passkey

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { step?: string; response?: unknown; label?: string }
    | null;
  const step = body?.step;
  try {
    if (step === "login-options") return NextResponse.json(await authenticationOptions());
    if (step === "login") {
      const email = await finishAuthentication(body!.response as never);
      if (!email) return NextResponse.json({ error: "Face ID didn't match. Use your email instead." }, { status: 401 });
      await startSession(email);
      return NextResponse.json({ ok: true });
    }
    const admin = await currentAdmin();
    if (!admin) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    if (step === "register-options") return NextResponse.json(await registrationOptions(admin));
    if (step === "register") {
      const ok = await finishRegistration(admin, body!.response as never, body?.label ?? null);
      return ok
        ? NextResponse.json({ ok: true })
        : NextResponse.json({ error: "Couldn't save Face ID. Try again." }, { status: 400 });
    }
  } catch (err) {
    console.error(`[admin] passkey ${step} failed:`, err);
    return NextResponse.json({ error: "Face ID didn't work. Use your email instead." }, { status: 400 });
  }
  return NextResponse.json({ error: "Unknown step" }, { status: 400 });
}

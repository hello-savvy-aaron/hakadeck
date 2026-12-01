import { NextResponse, type NextRequest } from "next/server";

// Pete's admin gate (docs/ADMIN-PLAN.md). This is only the quick check: no
// session cookie → the sign-in page. The real check (is the session alive, is
// the email allowed) is requireAdmin()/currentAdmin() in lib/admin/auth.ts,
// which every admin page and API route calls.
//
// A signed-in visit also re-sets the cookie for another 90 days, so Pete
// stays signed in as long as he opens it now and then.

const COOKIE = "haka_admin"; // = SESSION_COOKIE in lib/admin/auth.ts
const MAX_AGE = 90 * 86_400;

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(COOKIE)?.value;
  const isLogin = pathname === "/admin/login";

  if (!token && !isLogin) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "private, no-store");
  if (token) {
    res.cookies.set(COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: MAX_AGE,
    });
  }
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};

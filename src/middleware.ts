import { NextResponse, type NextRequest } from "next/server";

/**
 * Defence in depth: bounce anonymous visitors away from private routes before
 * any page work happens. This only checks that a session cookie exists — the
 * real authorization (signature lookup, role checks, suspension) always happens
 * server-side in the page/action, so a forged cookie still gets no data.
 */
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/my-matches",
  "/profile",
  "/team",
  "/notifications",
  "/room",
  "/admin",
];

const SESSION_COOKIE = "tmt_session";

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (!isProtected) return NextResponse.next();
  if (request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/my-matches/:path*",
    "/profile/:path*",
    "/team/:path*",
    "/notifications/:path*",
    "/room/:path*",
    "/admin/:path*",
  ],
};

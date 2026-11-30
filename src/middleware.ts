import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "tmt_session";
const ADMIN_HOST = "admin.tmtofficial.in";
const PUBLIC_HOSTS = new Set(["tmtofficial.in", "www.tmtofficial.in", "ff.tmtofficial.in"]);

const PLAYER_PROTECTED_PREFIXES = [
  "/dashboard",
  "/my-matches",
  "/profile",
  "/team",
  "/notifications",
  "/room",
];
const ADMIN_PREFIX = "/admin";
const ADMIN_AUTH_PATHS = new Set([
  "/login",
  "/forgot-password",
  "/reset-password",
  "/setup",
  "/api/auth/logout",
  "/api/bootstrap",
]);

function isPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function forbidden(): NextResponse {
  return new NextResponse("Forbidden", {
    status: 403,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hostname = request.nextUrl.hostname.toLowerCase();
  const isAdminHost = hostname === ADMIN_HOST;
  const isPublicHost = PUBLIC_HOSTS.has(hostname);
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const isAdminPath = isPath(pathname, ADMIN_PREFIX);

  // The admin hostname is a dedicated staff surface, not a second public site.
  if (isAdminHost) {
    if (pathname === "/") {
      const destination = request.nextUrl.clone();
      destination.pathname = ADMIN_PREFIX;
      destination.search = "";
      return NextResponse.redirect(destination);
    }

    const isAdminApiFile = isPath(pathname, "/api/files");
    const isAllowed = isAdminPath || ADMIN_AUTH_PATHS.has(pathname) || isAdminApiFile;
    if (!isAllowed) return new NextResponse("Not Found", { status: 404 });

    if (isAdminPath && !hasSession) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "";
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  // Public production hosts must never expose the admin route tree.
  if (isPublicHost && isAdminPath) return forbidden();

  // Local development and preview hosts retain the normal protected-route flow.
  const isPlayerProtected = PLAYER_PROTECTED_PREFIXES.some((prefix) =>
    isPath(pathname, prefix),
  );
  const isProtected = isPlayerProtected || isAdminPath;
  if (!isProtected || hasSession) return NextResponse.next();

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};

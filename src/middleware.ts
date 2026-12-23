import { NextResponse, type NextRequest } from "next/server";
import { PASSWORD_PATH } from "@/lib/hati-account.mjs";

const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8080").replace(/\/+$/, "");
const SESSION_COOKIE = process.env.JWT_COOKIE_NAME || "hati_session";

function finalize(result: NextResponse) {
  result.headers.set("Cache-Control", "private, no-store, max-age=0");
  result.headers.set("Pragma", "no-cache");
  result.headers.set("Expires", "0");
  return result;
}

export default async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // BFF API proxy & health/verification routes pass straight to Next.js handlers
  if (pathname.startsWith("/api/v1/") || pathname === "/googled793e16609367b32.html") {
    return NextResponse.next();
  }

  // Retired legacy routes stay closed
  if (
    pathname === "/guest" ||
    pathname.startsWith("/guest/") ||
    pathname === "/customers" ||
    pathname.startsWith("/customers/") ||
    pathname === "/deals" ||
    pathname === "/reports" ||
    pathname === "/data-center"
  ) {
    return finalize(new NextResponse(null, { status: 404 }));
  }

  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  if (
    sessionToken &&
    (request.headers.get("next-router-prefetch") === "1" ||
      request.headers.get("purpose") === "prefetch")
  ) {
    return NextResponse.next();
  }
  let authenticated = false;
  let mustChange = false;

  if (sessionToken) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/v1/auth/me`, {
        headers: { cookie: `${SESSION_COOKIE}=${sessionToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        const actor = (await res.json()) as { mustChangePassword?: boolean };
        authenticated = true;
        mustChange = actor?.mustChangePassword === true;
      }
    } catch {
      authenticated = false;
    }
  }

  const isPublicRoute = pathname === "/login";
  if (!authenticated && !isPublicRoute) {
    return finalize(NextResponse.redirect(new URL("/login", request.url)));
  }
  if (authenticated && mustChange && pathname !== PASSWORD_PATH) {
    return finalize(NextResponse.redirect(new URL(PASSWORD_PATH, request.url)));
  }
  if (authenticated && isPublicRoute) {
    return finalize(NextResponse.redirect(new URL("/", request.url)));
  }
  return finalize(NextResponse.next({ request }));
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

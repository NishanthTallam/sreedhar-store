// proxy.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/admin", "/account", "/checkout"];
const AUTH_PREFIXES = ["/login", "/register", "/forgot-password"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const needsAuthCheck =
    PROTECTED_PREFIXES.some((p) => pathname.startsWith(p)) ||
    AUTH_PREFIXES.some((p) => pathname.startsWith(p));

  // Performance: skip the internal session fetch completely for public & API routes
  // (API routes perform their own authoritative auth/RBAC checks).
  if (!needsAuthCheck) {
    return NextResponse.next();
  }

  const origin =
    process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : request.nextUrl.origin;
  const betterAuthSessionUrl = new URL("/api/auth/get-session", origin);

  let session = null;
  try {
    const res = await fetch(betterAuthSessionUrl, {
      headers: {
        cookie: request.headers.get("cookie") || "",
      },
      cache: "no-store",
    });
    if (res.ok) {
      session = await res.json();
    }
  } catch {
    // Treat as unauthenticated on lookup failure
  }

  const isAuth = !!session?.user;
  const role = session?.user?.role;

  // Protect /admin routes
  if (pathname.startsWith("/admin")) {
    if (!isAuth) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== "ADMIN") {
      return NextResponse.redirect(new URL("/account", request.url));
    }
  }

  // Protect /account and /checkout routes
  if (pathname.startsWith("/account") || pathname.startsWith("/checkout")) {
    if (!isAuth) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
  }

  // Redirect authenticated users away from auth screens
  if (AUTH_PREFIXES.some((p) => pathname.startsWith(p))) {
    if (isAuth) {
      if (role === "ADMIN") {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      return NextResponse.redirect(new URL("/account", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Only run middleware on dynamic app routes — skip static assets, PWA files, and API routes.
     */
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons|icon.png|apple-icon.png|offline|.*\\.(?:png|jpg|jpeg|svg|webp|gif|ico|css|js|map)$).*)",
  ],
};

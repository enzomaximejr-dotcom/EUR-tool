// middleware.ts (repo root, next to package.json and the app/ folder)
// Every page and API route requires a valid login, except the login page itself.

import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession, isStillAllowed } from "./lib/access";

const OPEN_PATHS = new Set(["/login", "/api/auth/login", "/api/auth/logout", "/api/auth/request"]);

function deny(req: NextRequest, clearCookie: boolean) {
  const { pathname, search } = req.nextUrl;
  let res: NextResponse;
  if (pathname.startsWith("/api/")) {
    res = NextResponse.json({ error: "Not signed in." }, { status: 401 });
  } else {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    res = NextResponse.redirect(url);
  }
  if (clearCookie) res.cookies.delete(COOKIE);
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (OPEN_PATHS.has(pathname)) return NextResponse.next();

  const session = await verifySession(req.cookies.get(COOKIE)?.value);
  if (!session) return deny(req, true);

  // Regular users are re-checked against the list, so blocking or removing someone takes effect quickly.
  if (session.role === "user" && !(await isStillAllowed(session.email))) return deny(req, true);

  // Admin area is for the admin only.
  if ((pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) && session.role !== "admin") {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Admins only." }, { status: 403 });
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
}

export const config = {
  // Skip static files so images, fonts and the Next.js bundles load without a check.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|ico|webp|css|js|map|txt|woff2?)$).*)"],
};

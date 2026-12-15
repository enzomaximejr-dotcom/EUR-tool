// app/api/auth/login/route.ts
// POST { email, code }. The admin signs in with ADMIN_EMAIL + ADMIN_PASSWORD.
// Everyone else signs in with their email + the access code the admin gave them.

import { NextRequest, NextResponse } from "next/server";
import {
  COOKIE,
  SESSION_SECONDS,
  hashCode,
  isEmail,
  normEmail,
  safeEqual,
  sbFetch,
  sessionSecretOk,
  signSession,
} from "../../../../lib/access";

export const dynamic = "force-dynamic";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: NextRequest) {
  let body: { email?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = normEmail(String(body.email ?? ""));
  const code = String(body.code ?? "").trim();
  if (!isEmail(email) || !code) {
    return NextResponse.json({ error: "Enter your email and access code." }, { status: 400 });
  }
  if (!sessionSecretOk()) {
    return NextResponse.json({ error: "Access control is not configured yet (SESSION_SECRET)." }, { status: 500 });
  }

  // Same message for every failure, so nobody can find out which emails are on the list.
  const fail = async () => {
    await wait(500);
    return NextResponse.json({ error: "Email or access code is not valid." }, { status: 401 });
  };

  let role: "admin" | "user" | null = null;

  const adminEmail = normEmail(process.env.ADMIN_EMAIL ?? "");
  const adminPassword = process.env.ADMIN_PASSWORD ?? "";

  if (adminEmail && adminPassword && email === adminEmail) {
    if (!safeEqual(code, adminPassword)) return fail();
    role = "admin";
  } else {
    try {
      const res = await sbFetch(
        `access_users?email=eq.${encodeURIComponent(email)}&select=email,code_hash,status,login_count`
      );
      if (!res.ok) {
        return NextResponse.json({ error: "Could not check access right now. Try again." }, { status: 503 });
      }
      const row = ((await res.json()) as any[])[0];
      if (!row || row.status !== "active") return fail();
      if (!safeEqual(await hashCode(email, code), String(row.code_hash))) return fail();
      role = "user";
      await sbFetch(`access_users?email=eq.${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          last_login_at: new Date().toISOString(),
          login_count: (row.login_count ?? 0) + 1,
        }),
      });
    } catch {
      return NextResponse.json({ error: "Access control is not configured yet (Supabase)." }, { status: 500 });
    }
  }

  const token = await signSession({
    email,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS,
  });

  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return res;
}

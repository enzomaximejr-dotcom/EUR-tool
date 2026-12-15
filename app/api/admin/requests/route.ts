// app/api/admin/requests/route.ts
// Admin-only. List pending access requests, approve one (creates the person + a code), or dismiss it.

import { NextRequest, NextResponse } from "next/server";
import {
  COOKIE,
  generateCode,
  hashCode,
  isEmail,
  normEmail,
  sbFetch,
  verifySession,
} from "../../../../lib/access";

export const dynamic = "force-dynamic";

async function requireAdmin(req: NextRequest) {
  const s = await verifySession(req.cookies.get(COOKIE)?.value);
  return s && s.role === "admin" ? s : null;
}

const noAccess = () => NextResponse.json({ error: "Admins only." }, { status: 403 });
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const reqEq = (email: string) => `access_requests?email=eq.${encodeURIComponent(email)}`;

export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  try {
    const res = await sbFetch("access_requests?select=email,message,requested_at&order=requested_at.desc");
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return bad(`Could not load requests (${res.status}): ${detail}`, 502);
    }
    return NextResponse.json({ requests: await res.json() });
  } catch {
    return bad("Supabase is not configured.", 500);
  }
}

// { email, action: "approve" }  adds the person and returns their one-time code.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  let body: { email?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request.");
  }
  const email = normEmail(String(body.email ?? ""));
  if (!isEmail(email) || body.action !== "approve") return bad("Invalid request.");

  const found = await sbFetch(`${reqEq(email)}&select=message`);
  const message = found.ok ? (((await found.json()) as { message: string | null }[])[0]?.message ?? null) : null;

  const code = generateCode();
  const add = await sbFetch("access_users", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ email, code_hash: await hashCode(email, code), note: message }),
  });
  if (add.status === 409) {
    await sbFetch(reqEq(email), { method: "DELETE", headers: { Prefer: "return=minimal" } });
    return bad("That email is already on the list.", 409);
  }
  if (!add.ok) return bad(`Could not approve (${add.status}).`, 502);

  await sbFetch(reqEq(email), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  return NextResponse.json({ email, code });
}

// ?email=...  dismisses a request.
export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  const email = normEmail(req.nextUrl.searchParams.get("email") ?? "");
  if (!isEmail(email)) return bad("That is not a valid email address.");
  const res = await sbFetch(reqEq(email), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (!res.ok) return bad(`Dismiss failed (${res.status}).`, 502);
  return NextResponse.json({ ok: true });
}

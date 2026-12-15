// app/api/admin/users/route.ts
// Admin-only. List, add, block/unblock, reset code, remove.

import { NextRequest, NextResponse } from "next/server";
import {
  COOKIE,
  generateCode,
  hashCode,
  isEmail,
  normEmail,
  sbFetch,
  supabaseHostInfo,
  verifySession,
} from "../../../../lib/access";

export const dynamic = "force-dynamic";

async function requireAdmin(req: NextRequest) {
  const s = await verifySession(req.cookies.get(COOKIE)?.value);
  return s && s.role === "admin" ? s : null;
}

const noAccess = () => NextResponse.json({ error: "Admins only." }, { status: 403 });
const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });
const eq = (email: string) => `access_users?email=eq.${encodeURIComponent(email)}`;

// List everyone on the list.
export async function GET(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  try {
    const res = await sbFetch(
      "access_users?select=email,status,note,created_at,last_login_at,login_count&order=created_at.desc"
    );
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      return bad(`Database error (${res.status}): ${detail} [${supabaseHostInfo()}]`, 502);
    }
    return NextResponse.json({ users: await res.json() });
  } catch {
    return bad("Supabase is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).", 500);
  }
}

// Add someone. Returns their access code once. It is never stored in readable form.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  let body: { email?: string; note?: string };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request.");
  }
  const email = normEmail(String(body.email ?? ""));
  if (!isEmail(email)) return bad("That is not a valid email address.");
  const note = String(body.note ?? "").trim().slice(0, 200) || null;

  const code = generateCode();
  const res = await sbFetch("access_users", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ email, code_hash: await hashCode(email, code), note }),
  });
  if (res.status === 409) return bad("That email is already on the list.", 409);
  if (!res.ok) return bad(`Could not add the user (${res.status}).`, 502);
  return NextResponse.json({ email, code });
}

// { email, action: "block" | "unblock" | "reset" }
export async function PATCH(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  let body: { email?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request.");
  }
  const email = normEmail(String(body.email ?? ""));
  if (!isEmail(email)) return bad("That is not a valid email address.");

  if (body.action === "block" || body.action === "unblock") {
    const res = await sbFetch(eq(email), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: body.action === "block" ? "blocked" : "active" }),
    });
    if (!res.ok) return bad(`Update failed (${res.status}).`, 502);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reset") {
    const code = generateCode();
    const res = await sbFetch(eq(email), {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ code_hash: await hashCode(email, code) }),
    });
    if (!res.ok) return bad(`Update failed (${res.status}).`, 502);
    return NextResponse.json({ email, code });
  }

  return bad("Unknown action.");
}

// ?email=someone@example.com  removes them from the list.
export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin(req))) return noAccess();
  const email = normEmail(req.nextUrl.searchParams.get("email") ?? "");
  if (!isEmail(email)) return bad("That is not a valid email address.");
  const res = await sbFetch(eq(email), { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (!res.ok) return bad(`Delete failed (${res.status}).`, 502);
  return NextResponse.json({ ok: true });
}

// app/api/auth/request/route.ts
// Public. Someone without an access code asks to be let in.
// The request is saved for the admin, and (if RESEND_API_KEY is set) emailed to ADMIN_EMAIL.

import { NextRequest, NextResponse } from "next/server";
import { isEmail, normEmail, sbFetch } from "../../../../lib/access";

export const dynamic = "force-dynamic";

const MAX_PENDING = 50; // stops a flood of fake requests from filling the list or your inbox

async function notifyAdmin(email: string, message: string | null) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ADMIN_EMAIL;
  if (!key || !to) return; // email is optional, the request is still saved
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "VANTAGE <onboarding@resend.dev>",
        to: [to],
        subject: `VANTAGE access request: ${email}`,
        text:
          `${email} asked for access to VANTAGE.\n\n` +
          (message ? `Message: ${message}\n\n` : "") +
          `Open /admin on your site to approve or dismiss it.`,
      }),
    });
  } catch {
    /* ignore: the request is already saved */
  }
}

export async function POST(req: NextRequest) {
  let body: { email?: string; message?: string; website?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const ok = NextResponse.json({ ok: true });

  // Hidden field that real people never fill in. If a bot did, pretend it worked.
  if (body.website) return ok;

  const email = normEmail(String(body.email ?? ""));
  if (!isEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const message = String(body.message ?? "").trim().slice(0, 300) || null;
  const enc = encodeURIComponent(email);

  try {
    // Already on the list: same reply as everyone, so the list can't be probed.
    const exists = await sbFetch(`access_users?email=eq.${enc}&select=email`);
    if (exists.ok && ((await exists.json()) as unknown[]).length > 0) return ok;

    const count = await sbFetch("access_requests?select=email", {
      headers: { Prefer: "count=exact", Range: "0-0" },
    });
    const total = Number((count.headers.get("content-range") ?? "").split("/")[1] ?? 0);
    if (total >= MAX_PENDING) {
      return NextResponse.json(
        { error: "Too many requests are waiting right now. Please try again later." },
        { status: 429 }
      );
    }

    const ins = await sbFetch("access_requests?on_conflict=email", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify({ email, message }),
    });
    if (!ins.ok) {
      return NextResponse.json({ error: "Could not send the request. Try again later." }, { status: 502 });
    }
    const rows = (await ins.json()) as unknown[];
    if (rows.length > 0) await notifyAdmin(email, message); // only for a new request, not a repeat
    return ok;
  } catch {
    return NextResponse.json({ error: "Requests are not available right now." }, { status: 500 });
  }
}

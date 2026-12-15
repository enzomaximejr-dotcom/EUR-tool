// app/api/auth/logout/route.ts
import { NextResponse } from "next/server";
import { COOKIE } from "../../../../lib/access";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}

import { NextResponse } from "next/server";
import { analyzeAsset, type Candle, type Timeframe } from "../../../lib/analysis";
import { getCandles } from "../../../lib/providers/twelvedata-candles";

export const dynamic = "force-dynamic";

// Requested timeframe first, then the higher timeframes used for multi-timeframe alignment.
const LADDER: Record<string, Timeframe[]> = {
  "1m": ["1m", "5m", "15m", "1h"],
  "5m": ["5m", "15m", "1h", "4h"],
  "15m": ["15m", "1h", "4h", "1d"],
  "30m": ["30m", "1h", "4h", "1d"],
  "1h": ["1h", "4h", "1d", "1w"],
  "2h": ["2h", "4h", "1d", "1w"],
  "4h": ["4h", "1d", "1w"],
  "1d": ["1d", "1w", "1M"],
  "1w": ["1w", "1M"],
};

export async function GET(req: Request) {
  const u = new URL(req.url);
  const symbol = (u.searchParams.get("symbol") ?? "").trim();
  const tf = (u.searchParams.get("tf") ?? "1h") as Timeframe;
  if (!/^[A-Za-z0-9/._:-]{1,24}$/.test(symbol)) return NextResponse.json({ error: "Invalid symbol." }, { status: 400 });
  const frames = LADDER[tf];
  if (!frames) return NextResponse.json({ error: "Unsupported timeframe: " + tf }, { status: 400 });

  const results = await Promise.all(frames.map((f) => getCandles(symbol, f)));
  const byTf: Partial<Record<Timeframe, Candle[]>> = {};
  const errors: Record<string, string> = {};
  let fetchedAt: string | null = null;
  results.forEach((r, i) => {
    if (r.ok) { byTf[frames[i]] = r.candles; if (!fetchedAt || r.fetchedAt > fetchedAt) fetchedAt = r.fetchedAt; }
    else errors[frames[i]] = r.message;
  });

  const primary = results[0];
  if (!primary.ok) {
    const status = primary.reason === "not_configured" ? 503 : primary.reason === "rate_limited" ? 429 : primary.reason === "unsupported" ? 400 : 502;
    return NextResponse.json({ error: primary.message, reason: primary.reason }, { status, headers: { "Cache-Control": "no-store" } });
  }

  const analysis = analyzeAsset(byTf, tf, { source: "Twelve Data" });
  return NextResponse.json(
    { ...analysis, data: { source: "Twelve Data", symbol, requested: tf, loaded: Object.keys(byTf), errors, fetchedAt, droppedForming: primary.droppedForming } },
    { headers: { "Cache-Control": "no-store" } },
  );
}

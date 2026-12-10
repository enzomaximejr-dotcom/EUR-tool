import { NextResponse } from "next/server";
import { rankScans, scanAsset, type ScanResult, type Timeframe } from "../../../lib/analysis";
import { getCandles } from "../../../lib/providers/twelvedata-candles";

export const dynamic = "force-dynamic";

const TFS = ["5m", "15m", "30m", "1h", "2h", "4h", "1d"];
const MAX_SYMBOLS = 8; // Twelve Data free plan: 8 requests per minute

export async function GET(req: Request) {
  const u = new URL(req.url);
  const tf = (u.searchParams.get("tf") ?? "1h") as Timeframe;
  if (!TFS.includes(tf)) return NextResponse.json({ error: "Unsupported timeframe: " + tf }, { status: 400 });

  const requested = (u.searchParams.get("symbols") ?? "")
    .split(",").map((s) => s.trim()).filter((s) => /^[A-Za-z0-9/._:-]{1,24}$/.test(s));
  const symbols = Array.from(new Set(requested.map((s) => s.toUpperCase())));
  if (symbols.length === 0) return NextResponse.json({ error: "Enter at least one valid symbol." }, { status: 400 });
  const used = symbols.slice(0, MAX_SYMBOLS);

  const now = Date.now();
  const results = await Promise.all(used.map(async (symbol) => ({ symbol, res: await getCandles(symbol, tf, 500) })));

  const items: { symbol: string; scan: ScanResult; lastCandle: number }[] = [];
  const errors: Record<string, string> = {};
  for (const { symbol, res } of results) {
    if (res.ok) items.push({ symbol, scan: scanAsset(res.candles, tf, now), lastCandle: res.candles[res.candles.length - 1].t });
    else errors[symbol] = res.message;
  }
  if (items.length === 0) {
    const first = Object.values(errors)[0] ?? "No data.";
    return NextResponse.json({ error: first, errors }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(
    { items: rankScans(items), errors, tf, source: "Twelve Data", scannedAt: new Date(now).toISOString(), capped: symbols.length > MAX_SYMBOLS },
    { headers: { "Cache-Control": "no-store" } },
  );
}

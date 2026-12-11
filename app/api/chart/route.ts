import { NextResponse } from "next/server";
import { closes, ema, rsi, type Timeframe } from "../../../lib/analysis";
import { getCandles } from "../../../lib/providers/twelvedata-candles";

export const dynamic = "force-dynamic";

const TFS = ["5m", "15m", "30m", "1h", "2h", "4h", "1d", "1w"];
const SHOW = 120; // candles drawn. Indicators are computed on all 500 so EMA200 is valid at the left edge.

const tail = (a: ReadonlyArray<number | null | undefined>) =>
  a.slice(-SHOW).map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null));

export async function GET(req: Request) {
  const u = new URL(req.url);
  const symbol = (u.searchParams.get("symbol") ?? "").trim().toUpperCase();
  const tf = u.searchParams.get("tf") ?? "1h";
  if (!/^[A-Z0-9/._:-]{1,24}$/.test(symbol)) return NextResponse.json({ error: "Invalid symbol." }, { status: 400 });
  if (!TFS.includes(tf)) return NextResponse.json({ error: "Unsupported timeframe: " + tf }, { status: 400 });

  const res = await getCandles(symbol, tf as Timeframe, 500);
  if (!res.ok) {
    const status = res.reason === "not_configured" ? 503 : res.reason === "rate_limited" ? 429 : res.reason === "unsupported" ? 400 : 502;
    return NextResponse.json({ error: res.message, reason: res.reason }, { status, headers: { "Cache-Control": "no-store" } });
  }

  const cd = res.candles;
  const c = closes(cd);
  return NextResponse.json(
    {
      symbol,
      tf,
      source: res.source,
      fetchedAt: res.fetchedAt,
      cached: res.cached,
      droppedForming: res.droppedForming,
      bars: cd.length,
      candles: cd.slice(-SHOW).map((x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c })),
      ema20: tail(ema(c, 20)),
      ema50: tail(ema(c, 50)),
      ema200: tail(ema(c, 200)),
      rsi: tail(rsi(c)),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

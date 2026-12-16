export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const symbol = (q.get("symbol") ?? "").trim().toUpperCase();
  const interval = q.get("interval") ?? "1h";
  if (!/^[A-Z0-9./:]{1,20}$/.test(symbol)) return fail("Enter a symbol, e.g. EUR/USD, BTC/USD or AAPL.");
  if (!["15min", "1h", "4h", "1day"].includes(interval)) return fail("Unsupported timeframe.");
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) return fail("Market data key is not set.", 500);

  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=15&apikey=${key}`;
  const data: any = await fetch(url, { cache: "no-store" }).then((r) => r.json()).catch(() => null);
  const rows: any[] = data?.values ?? [];
  if (rows.length < 15) return fail(data?.message ?? "No market data for that symbol.", 502);

  // ATR(14): average true range; rows are newest first
  let total = 0;
  for (let i = 0; i < 14; i++) {
    const high = Number(rows[i].high), low = Number(rows[i].low), prev = Number(rows[i + 1].close);
    total += Math.max(high - low, Math.abs(high - prev), Math.abs(low - prev));
  }
  return Response.json({ price: Number(rows[0].close), atr: total / 14 });
}

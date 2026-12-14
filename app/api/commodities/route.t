import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Whitelist: keep in sync with the groups in app/commodities/page.tsx.
// Each symbol costs one Twelve Data credit per request, so the response is cached for 60 seconds.
// Check each symbol against your Twelve Data plan; ones the provider rejects show as "Not available".
const SYMBOLS = ["XAU/USD", "XAG/USD", "XPT/USD", "XPD/USD", "WTI/USD", "XBR/USD", "NG/USD"];

type RawQuote = {
  symbol?: string;
  close?: string;
  change?: string;
  percent_change?: string;
  previous_close?: string;
  high?: string;
  low?: string;
  timestamp?: number;
  is_market_open?: boolean;
  status?: string;
  code?: number;
  message?: string;
};

function num(v: string | undefined): number | null {
  if (v === undefined) return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

export async function GET() {
  // Use the same environment variable your forex code reads. Rename here if yours differs.
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "TWELVE_DATA_API_KEY is not set in the Cloudflare environment." },
      { status: 503 }
    );
  }

  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(SYMBOLS.join(","))}&apikey=${key}`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    const json = (await res.json()) as Record<string, RawQuote> & RawQuote;

    // A top-level error (bad key, rate limit) has no per-symbol keys.
    if (json.status === "error" && !json[SYMBOLS[0]]) {
      return NextResponse.json(
        { error: json.message ?? "The data provider returned an error." },
        { status: 502 }
      );
    }

    const quotes = SYMBOLS.map((symbol) => {
      const q = json[symbol] as RawQuote | undefined;
      const price = q ? num(q.close) : null;
      if (!q || q.status === "error" || price === null) {
        return { symbol, ok: false as const, message: q?.message ?? "No data returned for this symbol." };
      }
      return {
        symbol,
        ok: true as const,
        price,
        change: num(q.change),
        percentChange: num(q.percent_change),
        previousClose: num(q.previous_close),
        high: num(q.high),
        low: num(q.low),
        timestamp: q.timestamp ?? null,
        marketOpen: q.is_market_open ?? null,
      };
    });

    return NextResponse.json(
      { source: "Twelve Data", fetchedAt: new Date().toISOString(), quotes },
      { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=30" } }
    );
  } catch {
    return NextResponse.json({ error: "Could not reach the data provider." }, { status: 502 });
  }
}

export type ForexQuote = {
  symbol: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  updatedAt: string | null;
  marketOpen: boolean | null;
};

export type ForexResult =
  | { ok: true; quotes: ForexQuote[]; fetchedAt: string; source: string }
  | { ok: false; reason: "not_configured" | "request_failed"; message: string };

export const MAJOR_PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD"];

const BASE = "https://api.twelvedata.com";
// 7 pairs cost 7 credits per refresh. The free plan allows 8 credits per minute and 800 per day,
// so we cache for 5 minutes. Best-effort cache, per server instance only.
const TTL_MS = 300000;
let cache: { at: number; quotes: ForexQuote[] } | null = null;

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseQuote(raw: unknown): ForexQuote | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.status === "error") return null;
  if (typeof r.symbol !== "string") return null;
  const ts = num(r.timestamp);
  return {
    symbol: r.symbol,
    price: num(r.close),
    change: num(r.change),
    changePercent: num(r.percent_change),
    open: num(r.open),
    high: num(r.high),
    low: num(r.low),
    updatedAt: ts === null ? null : new Date(ts * 1000).toISOString(),
    marketOpen: typeof r.is_market_open === "boolean" ? r.is_market_open : null,
  };
}

export async function getMajorForex(): Promise<ForexResult> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) {
    return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };
  }

  if (cache && Date.now() - cache.at < TTL_MS) {
    return {
      ok: true,
      quotes: cache.quotes,
      fetchedAt: new Date(cache.at).toISOString(),
      source: "Twelve Data (cached up to 5 minutes)",
    };
  }

  try {
    const url =
      BASE + "/quote?symbol=" + encodeURIComponent(MAJOR_PAIRS.join(",")) + "&apikey=" + encodeURIComponent(key);

    const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    if (!res.ok) {
      return { ok: false, reason: "request_failed", message: "Twelve Data responded with HTTP " + res.status + "." };
    }

    const body: unknown = await res.json();
    if (typeof body !== "object" || body === null) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected response format." };
    }

    const b = body as Record<string, unknown>;
    if (b.status === "error") {
      const msg = typeof b.message === "string" ? b.message : "Unknown provider error.";
      return { ok: false, reason: "request_failed", message: msg };
    }

    // One symbol returns the quote directly; several return an object keyed by symbol.
    const rows: unknown[] = typeof b.symbol === "string" ? [b] : Object.values(b);
    const quotes: ForexQuote[] = [];
    for (const row of rows) {
      const q = parseQuote(row);
      if (q) quotes.push(q);
    }

    if (quotes.length === 0) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned no valid quotes." };
    }

    cache = { at: Date.now(), quotes };
    return { ok: true, quotes, fetchedAt: new Date().toISOString(), source: "Twelve Data" };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

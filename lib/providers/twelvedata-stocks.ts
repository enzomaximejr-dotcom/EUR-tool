import type { Candle } from "./coingecko";

export type StockQuote = {
  symbol: string;
  name: string | null;
  exchange: string | null;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  previousClose: number | null;
  volume: number | null;
  marketOpen: boolean | null;
  quotedAt: string | null;
};

export type StockQuotesResult =
  | {
      ok: true;
      quotes: StockQuote[];
      failed: { symbol: string; message: string }[];
      fetchedAt: string;
      source: string;
    }
  | { ok: false; reason: "not_configured" | "rate_limited" | "request_failed"; message: string };

export type StockCandlesResult =
  | { ok: true; candles: Candle[]; fetchedAt: string; source: string; droppedForming: boolean }
  | {
      ok: false;
      reason: "not_configured" | "invalid_input" | "rate_limited" | "request_failed";
      message: string;
    };

// Free plan: 8 API credits per minute and 800 per day, shared with everything else that uses the key.
export const DEFAULT_STOCKS = [
  { symbol: "AAPL", sector: "Technology" },
  { symbol: "MSFT", sector: "Technology" },
  { symbol: "NVDA", sector: "Technology" },
  { symbol: "JPM", sector: "Financials" },
  { symbol: "XOM", sector: "Energy" },
  { symbol: "JNJ", sector: "Health care" },
];

export const STOCK_TIMEFRAMES: { key: string; label: string; interval: string; ms: number; intraday: boolean }[] = [
  { key: "1m", label: "1m", interval: "1min", ms: 60000, intraday: true },
  { key: "5m", label: "5m", interval: "5min", ms: 300000, intraday: true },
  { key: "15m", label: "15m", interval: "15min", ms: 900000, intraday: true },
  { key: "30m", label: "30m", interval: "30min", ms: 1800000, intraday: true },
  { key: "1h", label: "1H", interval: "1h", ms: 3600000, intraday: true },
  { key: "2h", label: "2H", interval: "2h", ms: 7200000, intraday: true },
  { key: "4h", label: "4H", interval: "4h", ms: 14400000, intraday: true },
  { key: "1d", label: "D", interval: "1day", ms: 86400000, intraday: false },
  { key: "1w", label: "W", interval: "1week", ms: 604800000, intraday: false },
  { key: "1M", label: "M", interval: "1month", ms: 2678400000, intraday: false },
];

const BASE = "https://api.twelvedata.com";
const QUOTE_TTL_MS = 300000;

// Best-effort caches, per server instance only. They protect the free-plan credit limits.
let quoteCache: { at: number; key: string; quotes: StockQuote[]; failed: { symbol: string; message: string }[] } | null = null;
const candleCache = new Map<string, { at: number; candles: Candle[]; droppedForming: boolean }>();

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  return null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function parseTime(s: string): number {
  return Date.parse(s.length <= 10 ? s + "T00:00:00Z" : s.replace(" ", "T") + "Z");
}

function errorOf(b: Record<string, unknown>): { code: number | null; message: string } | null {
  if (b.status !== "error") return null;
  const msg = typeof b.message === "string" ? b.message.slice(0, 200) : "Unknown error.";
  return { code: num(b.code), message: msg };
}

function parseQuote(raw: unknown, symbol: string): StockQuote | string {
  if (typeof raw !== "object" || raw === null) return "No data returned.";
  const r = raw as Record<string, unknown>;
  const err = errorOf(r);
  if (err) return err.message;
  const price = num(r.close);
  if (price === null) return "No price in response.";
  const ts = num(r.timestamp);
  return {
    symbol: str(r.symbol) || symbol,
    name: str(r.name),
    exchange: str(r.exchange),
    price,
    change: num(r.change),
    changePercent: num(r.percent_change),
    open: num(r.open),
    high: num(r.high),
    low: num(r.low),
    previousClose: num(r.previous_close),
    volume: num(r.volume),
    marketOpen: typeof r.is_market_open === "boolean" ? r.is_market_open : null,
    quotedAt: ts !== null ? new Date(ts * 1000).toISOString() : null,
  };
}

export async function getStockQuotes(symbols: string[]): Promise<StockQuotesResult> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) {
    return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };
  }

  const ck = symbols.join(",");
  if (quoteCache && quoteCache.key === ck && Date.now() - quoteCache.at < QUOTE_TTL_MS) {
    return {
      ok: true,
      quotes: quoteCache.quotes,
      failed: quoteCache.failed,
      fetchedAt: new Date(quoteCache.at).toISOString(),
      source: "Twelve Data (cached up to 5 minutes)",
    };
  }

  try {
    const url = BASE + "/quote?symbol=" + encodeURIComponent(ck) + "&apikey=" + encodeURIComponent(key);
    const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    if (typeof body !== "object" || body === null) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected response." };
    }
    const b = body as Record<string, unknown>;

    const top = errorOf(b);
    if (top || !res.ok) {
      const code = top ? top.code : res.status;
      const message = top ? top.message : "HTTP " + res.status + ".";
      if (code === 429 || res.status === 429) {
        return { ok: false, reason: "rate_limited", message: "Twelve Data rate limit reached. " + message };
      }
      return { ok: false, reason: "request_failed", message: "Twelve Data: " + message };
    }

    const quotes: StockQuote[] = [];
    const failed: { symbol: string; message: string }[] = [];

    if (symbols.length === 1) {
      const q = parseQuote(b, symbols[0]);
      if (typeof q === "string") failed.push({ symbol: symbols[0], message: q });
      else quotes.push(q);
    } else {
      for (const s of symbols) {
        const q = parseQuote(b[s], s);
        if (typeof q === "string") failed.push({ symbol: s, message: q });
        else quotes.push(q);
      }
    }

    if (quotes.length === 0) {
      return { ok: false, reason: "request_failed", message: "No valid quotes were returned." };
    }

    quoteCache = { at: Date.now(), key: ck, quotes, failed };
    return { ok: true, quotes, failed, fetchedAt: new Date().toISOString(), source: "Twelve Data" };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

export async function getStockCandles(symbol: string, tfKey: string): Promise<StockCandlesResult> {
  const sym = symbol.toUpperCase();
  if (!/^[A-Z0-9.\-]{1,10}$/.test(sym)) {
    return { ok: false, reason: "invalid_input", message: "Invalid symbol." };
  }
  const tf = STOCK_TIMEFRAMES.find((t) => t.key === tfKey);
  if (!tf) {
    return { ok: false, reason: "invalid_input", message: "Unsupported timeframe." };
  }

  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) {
    return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };
  }

  const ck = sym + "|" + tf.key;
  const ttl = tf.ms <= 3600000 ? 300000 : 1800000;
  const hit = candleCache.get(ck);
  if (hit && Date.now() - hit.at < ttl) {
    return {
      ok: true,
      candles: hit.candles,
      fetchedAt: new Date(hit.at).toISOString(),
      source: "Twelve Data (cached)",
      droppedForming: hit.droppedForming,
    };
  }

  try {
    const url =
      BASE +
      "/time_series?symbol=" +
      encodeURIComponent(sym) +
      "&interval=" +
      tf.interval +
      "&outputsize=120&order=ASC&timezone=UTC&apikey=" +
      encodeURIComponent(key);
    const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    if (typeof body !== "object" || body === null) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected response." };
    }
    const b = body as Record<string, unknown>;

    const err = errorOf(b);
    if (err || !res.ok) {
      const code = err ? err.code : res.status;
      const message = err ? err.message : "HTTP " + res.status + ".";
      if (code === 429 || res.status === 429) {
        return { ok: false, reason: "rate_limited", message: "Twelve Data rate limit reached. " + message };
      }
      return { ok: false, reason: "request_failed", message: "Twelve Data: " + message };
    }
    if (!Array.isArray(b.values)) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected format." };
    }

    const candles: Candle[] = [];
    for (const row of b.values) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      const dt = typeof r.datetime === "string" ? parseTime(r.datetime) : NaN;
      const open = num(r.open);
      const high = num(r.high);
      const low = num(r.low);
      const close = num(r.close);
      if (Number.isNaN(dt) || open === null || high === null || low === null || close === null) continue;
      candles.push({ time: dt, open, high, low, close });
    }
    candles.sort((x, y) => x.time - y.time);

    // A candle that has not closed yet keeps changing, so it is left out.
    let droppedForming = false;
    if (candles.length > 0 && candles[candles.length - 1].time + tf.ms > Date.now()) {
      candles.pop();
      droppedForming = true;
    }
    if (candles.length === 0) {
      return { ok: false, reason: "request_failed", message: "No closed candles were returned for " + sym + "." };
    }

    if (candleCache.size > 100) candleCache.clear();
    candleCache.set(ck, { at: Date.now(), candles, droppedForming });
    return { ok: true, candles, fetchedAt: new Date().toISOString(), source: "Twelve Data", droppedForming };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

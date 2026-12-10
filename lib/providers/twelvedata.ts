import type { Candle, Timeframe } from "../analysis";
import { TF_MS } from "../analysis";

// Twelve Data intervals. 3m is not offered by Twelve Data.
const INTERVAL: Partial<Record<Timeframe, string>> = {
  "1m": "1min", "5m": "5min", "15m": "15min", "30m": "30min",
  "1h": "1h", "2h": "2h", "4h": "4h", "1d": "1day", "1w": "1week", "1M": "1month",
};

export type CandleResult =
  | { ok: true; candles: Candle[]; source: string; fetchedAt: string; cached: boolean; droppedForming: boolean }
  | { ok: false; reason: "not_configured" | "unsupported" | "rate_limited" | "request_failed"; message: string };

type Entry = { at: number; candles: Candle[]; fetchedAt: string; droppedForming: boolean };
// Best-effort cache, per server instance only (protects the free-tier rate limit).
const cache = new Map<string, Entry>();
const ttl = (tf: Timeframe) => (TF_MS[tf] <= 900_000 ? 60_000 : TF_MS[tf] <= 14_400_000 ? 300_000 : 1_800_000);

function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  if (typeof v === "string" && v.trim() !== "") { const x = Number(v); return Number.isFinite(x) ? x : NaN; }
  return NaN;
}
// We request timezone=UTC, so datetimes are UTC: "YYYY-MM-DD HH:mm:ss" or "YYYY-MM-DD".
function parseTime(s: string): number {
  return Date.parse(s.length <= 10 ? s + "T00:00:00Z" : s.replace(" ", "T") + "Z");
}

export async function getCandles(symbol: string, tf: Timeframe, count = 500): Promise<CandleResult> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };
  const interval = INTERVAL[tf];
  if (!interval) return { ok: false, reason: "unsupported", message: "Twelve Data does not provide the " + tf + " timeframe." };

  const ck = symbol.toUpperCase() + "|" + tf;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < ttl(tf)) {
    return { ok: true, candles: hit.candles, source: "Twelve Data", fetchedAt: hit.fetchedAt, cached: true, droppedForming: hit.droppedForming };
  }

  try {
    const url = "https://api.twelvedata.com/time_series?symbol=" + encodeURIComponent(symbol) + "&interval=" + interval +
      "&outputsize=" + count + "&order=ASC&timezone=UTC";
    const res = await fetch(url, { headers: { Authorization: "apikey " + key, accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    const b = (body ?? {}) as Record<string, unknown>;

    if (b.status === "error" || !res.ok) {
      const code = num(b.code), msg = typeof b.message === "string" ? b.message.slice(0, 200) : "HTTP " + res.status;
      if (code === 429 || res.status === 429) return { ok: false, reason: "rate_limited", message: "Twelve Data rate limit reached. Try again in a minute. " + msg };
      return { ok: false, reason: "request_failed", message: "Twelve Data: " + msg };
    }
    if (!Array.isArray(b.values)) return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected format." };

    let candles: Candle[] = [];
    for (const row of b.values) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      const t = typeof r.datetime === "string" ? parseTime(r.datetime) : NaN;
      const o = num(r.open), h = num(r.high), l = num(r.low), c = num(r.close), v = num(r.volume);
      if ([t, o, h, l, c].some(Number.isNaN)) continue;
      candles.push({ t, o, h, l, c, v: Number.isNaN(v) ? null : v });
    }
    candles.sort((x, y) => x.t - y.t);
    if (candles.length && candles.every((x) => x.v === null || x.v === 0)) candles = candles.map((x) => ({ ...x, v: null }));

    // Never analyse a candle that is still forming: its values change until it closes.
    let droppedForming = false;
    if (candles.length && candles[candles.length - 1].t + TF_MS[tf] > Date.now()) { candles.pop(); droppedForming = true; }
    if (candles.length === 0) return { ok: false, reason: "request_failed", message: "Twelve Data returned no usable candles for " + symbol + "." };

    const fetchedAt = new Date().toISOString();
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
    cache.set(ck, { at: Date.now(), candles, fetchedAt, droppedForming });
    return { ok: true, candles, source: "Twelve Data", fetchedAt, cached: false, droppedForming };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

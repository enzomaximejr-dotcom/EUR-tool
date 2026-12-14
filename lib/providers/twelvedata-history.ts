import type { Candle } from "./coingecko";

export const BACKTEST_TIMEFRAMES: { key: string; label: string; interval: string; ms: number; intraday: boolean }[] = [
  { key: "1h", label: "1 hour", interval: "1h", ms: 3600000, intraday: true },
  { key: "4h", label: "4 hour", interval: "4h", ms: 14400000, intraday: true },
  { key: "1d", label: "Daily", interval: "1day", ms: 86400000, intraday: false },
  { key: "1w", label: "Weekly", interval: "1week", ms: 604800000, intraday: false },
];

export type HistoryResult =
  | {
      ok: true;
      bars: Candle[];
      fetchedAt: string;
      source: string;
      droppedForming: boolean;
      hitLimit: boolean;
    }
  | { ok: false; reason: "not_configured" | "invalid_input" | "rate_limited" | "request_failed"; message: string };

const BASE = "https://api.twelvedata.com";
const TTL_MS = 1800000;
const MAX_BARS = 5000;

// Best-effort cache, per server instance only. History is costly in credits, so it is kept for 30 minutes.
const cache = new Map<string, { at: number; bars: Candle[]; droppedForming: boolean; hitLimit: boolean }>();

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  return null;
}

function parseTime(s: string): number {
  return Date.parse(s.length <= 10 ? s + "T00:00:00Z" : s.replace(" ", "T") + "Z");
}

export async function getHistory(symbol: string, tfKey: string, start: string, end: string): Promise<HistoryResult> {
  const sym = symbol.toUpperCase();
  if (!/^[A-Z0-9./-]{1,12}$/.test(sym)) return { ok: false, reason: "invalid_input", message: "Invalid symbol." };
  const tf = BACKTEST_TIMEFRAMES.find((t) => t.key === tfKey);
  if (!tf) return { ok: false, reason: "invalid_input", message: "Unsupported timeframe." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return { ok: false, reason: "invalid_input", message: "Invalid dates." };
  }

  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };

  const ck = sym + "|" + tf.key + "|" + start + "|" + end;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) {
    return {
      ok: true,
      bars: hit.bars,
      fetchedAt: new Date(hit.at).toISOString(),
      source: "Twelve Data (cached up to 30 minutes)",
      droppedForming: hit.droppedForming,
      hitLimit: hit.hitLimit,
    };
  }

  try {
    const url =
      BASE +
      "/time_series?symbol=" +
      encodeURIComponent(sym) +
      "&interval=" +
      tf.interval +
      "&start_date=" +
      start +
      "&end_date=" +
      end +
      "&outputsize=" +
      MAX_BARS +
      "&order=ASC&timezone=UTC&apikey=" +
      encodeURIComponent(key);
    const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    if (typeof body !== "object" || body === null) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected response." };
    }
    const b = body as Record<string, unknown>;

    if (b.status === "error" || !res.ok) {
      const code = num(b.code);
      const message = typeof b.message === "string" ? b.message.slice(0, 200) : "HTTP " + res.status + ".";
      if (code === 429 || res.status === 429) {
        return { ok: false, reason: "rate_limited", message: "Twelve Data rate limit reached. " + message };
      }
      return { ok: false, reason: "request_failed", message: "Twelve Data: " + message };
    }
    if (!Array.isArray(b.values)) {
      return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected format." };
    }

    const bars: Candle[] = [];
    for (const row of b.values) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      const t = typeof r.datetime === "string" ? parseTime(r.datetime) : NaN;
      const open = num(r.open);
      const high = num(r.high);
      const low = num(r.low);
      const close = num(r.close);
      if (Number.isNaN(t) || open === null || high === null || low === null || close === null) continue;
      if (open <= 0 || high <= 0 || low <= 0 || close <= 0 || high < low) continue;
      bars.push({ time: t, open, high, low, close });
    }
    bars.sort((x, y) => x.time - y.time);

    // Remove duplicate timestamps, keeping the first.
    const unique: Candle[] = [];
    for (const bar of bars) {
      if (unique.length === 0 || unique[unique.length - 1].time !== bar.time) unique.push(bar);
    }

    // A bar that has not closed yet keeps changing, so it is left out.
    let droppedForming = false;
    if (unique.length > 0 && unique[unique.length - 1].time + tf.ms > Date.now()) {
      unique.pop();
      droppedForming = true;
    }
    if (unique.length === 0) {
      return { ok: false, reason: "request_failed", message: "No usable bars were returned for " + sym + " in that range." };
    }

    const hitLimit = b.values.length >= MAX_BARS;
    if (cache.size > 30) cache.clear();
    cache.set(ck, { at: Date.now(), bars: unique, droppedForming, hitLimit });
    return { ok: true, bars: unique, fetchedAt: new Date().toISOString(), source: "Twelve Data", droppedForming, hitLimit };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

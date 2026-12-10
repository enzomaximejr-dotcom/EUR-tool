export type ForexQuote = {
  symbol: string;
  price: number | null;
  changePct: number | null;
  high: number | null;
  low: number | null;
  updatedAt: string | null;
};

export type ForexResult =
  | { ok: true; quotes: ForexQuote[]; fetchedAt: string; source: string }
  | { ok: false; reason: "not_configured" | "request_failed"; message: string };

const MAJORS = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD"];

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") { const x = Number(v); return Number.isFinite(x) ? x : null; }
  return null;
}

export async function getMajorForex(): Promise<ForexResult> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) return { ok: false, reason: "not_configured", message: "TWELVEDATA_API_KEY is not set." };
  try {
    const url = "https://api.twelvedata.com/quote?symbol=" + encodeURIComponent(MAJORS.join(",")) + "&timezone=UTC";
    const res = await fetch(url, { headers: { Authorization: "apikey " + key, accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    if (typeof body !== "object" || body === null) return { ok: false, reason: "request_failed", message: "Twelve Data returned an unexpected response." };
    const b = body as Record<string, unknown>;
    if (b.status === "error") {
      return { ok: false, reason: "request_failed", message: "Twelve Data: " + (typeof b.message === "string" ? b.message.slice(0, 200) : "error") };
    }
    const quotes: ForexQuote[] = [];
    for (const sym of MAJORS) {
      const q = b[sym];
      if (typeof q !== "object" || q === null) continue;
      const r = q as Record<string, unknown>;
      if (r.status === "error") continue;
      const ts = num(r.timestamp);
      quotes.push({
        symbol: sym,
        price: num(r.close),
        changePct: num(r.percent_change),
        high: num(r.high),
        low: num(r.low),
        updatedAt: ts === null ? null : new Date(ts * 1000).toISOString(),
      });
    }
    if (quotes.length === 0) return { ok: false, reason: "request_failed", message: "Twelve Data returned no valid forex quotes (rate limit or plan limit)." };
    return { ok: true, quotes, fetchedAt: new Date().toISOString(), source: "Twelve Data" };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Twelve Data." };
  }
}

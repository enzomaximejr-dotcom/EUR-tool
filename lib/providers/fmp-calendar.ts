// Economic calendar from Financial Modeling Prep (an authorised data provider; not Forex Factory).
export type Impact = "high" | "medium" | "low" | "unknown";

export type CalendarEvent = {
  id: string;
  time: number | null; // epoch ms (UTC) or null when the provider gives no time
  country: string;
  currency: string;
  event: string;
  impact: Impact;
  previous: string | null;
  forecast: string | null;
  actual: string | null;
};

export type CalendarResult =
  | { ok: true; events: CalendarEvent[]; fetchedAt: string; source: string; cached: boolean }
  | { ok: false; reason: "not_configured" | "plan" | "request_failed"; message: string };

const COUNTRY_CCY: Record<string, string> = {
  US: "USD", EU: "EUR", EA: "EUR", DE: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", GB: "GBP", UK: "GBP",
  JP: "JPY", CH: "CHF", CA: "CAD", AU: "AUD", NZ: "NZD", CN: "CNY",
};

let cache: { at: number; key: string; events: CalendarEvent[]; fetchedAt: string } | null = null;
const TTL_MS = 10 * 60 * 1000;

function str(v: unknown): string | null {
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : null;
  if (typeof v === "string" && v.trim() !== "") return v.trim();
  return null;
}

// Assumption: FMP reports calendar times in UTC ("YYYY-MM-DD HH:mm:ss"). Verify against a second source.
function parseTime(v: unknown): number | null {
  if (typeof v !== "string" || v.length < 10) return null;
  if (v.length <= 10) return null; // date only: no time of day
  const t = Date.parse(v.replace(" ", "T") + (/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? "" : "Z"));
  return Number.isNaN(t) ? null : t;
}

function impactOf(v: unknown): Impact {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  return s === "high" ? "high" : s === "medium" ? "medium" : s === "low" ? "low" : "unknown";
}

function iso(d: Date) { return d.toISOString().slice(0, 10); }

export async function getEconomicCalendar(daysBack = 1, daysAhead = 7): Promise<CalendarResult> {
  const key = process.env.FMP_API_KEY;
  if (!key) return { ok: false, reason: "not_configured", message: "FMP_API_KEY is not set." };

  const now = Date.now();
  const from = iso(new Date(now - daysBack * 86_400_000)), to = iso(new Date(now + daysAhead * 86_400_000));
  const ck = from + "|" + to;
  if (cache && cache.key === ck && now - cache.at < TTL_MS) {
    return { ok: true, events: cache.events, fetchedAt: cache.fetchedAt, source: "Financial Modeling Prep", cached: true };
  }

  try {
    const url = "https://financialmodelingprep.com/stable/economic-calendar?from=" + from + "&to=" + to + "&apikey=" + encodeURIComponent(key);
    const res = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);

    if (!res.ok || !Array.isArray(body)) {
      const b = (body ?? {}) as Record<string, unknown>;
      const m = typeof b["Error Message"] === "string" ? b["Error Message"] : typeof b.message === "string" ? b.message : "HTTP " + res.status;
      const msg = String(m).slice(0, 220);
      if (res.status === 402 || res.status === 403 || /premium|subscription|plan|upgrade|restricted/i.test(msg)) {
        return { ok: false, reason: "plan", message: "FMP says this endpoint is not available on your plan: " + msg };
      }
      return { ok: false, reason: "request_failed", message: "FMP: " + msg };
    }

    const events: CalendarEvent[] = [];
    body.forEach((row, i) => {
      if (typeof row !== "object" || row === null) return;
      const r = row as Record<string, unknown>;
      const name = str(r.event);
      if (!name) return;
      const country = str(r.country) ?? "";
      const currency = (str(r.currency) ?? COUNTRY_CCY[country.toUpperCase()] ?? "").toUpperCase();
      events.push({
        id: String(i) + "|" + name + "|" + String(r.date ?? ""),
        time: parseTime(r.date), country, currency, event: name, impact: impactOf(r.impact),
        previous: str(r.previous), forecast: str(r.estimate ?? r.forecast), actual: str(r.actual),
      });
    });
    if (body.length > 0 && events.length === 0) {
      return { ok: false, reason: "request_failed", message: "FMP returned data in a format this page does not recognise." };
    }
    events.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
    const fetchedAt = new Date().toISOString();
    cache = { at: now, key: ck, events, fetchedAt };
    return { ok: true, events, fetchedAt, source: "Financial Modeling Prep", cached: false };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach Financial Modeling Prep." };
  }
}

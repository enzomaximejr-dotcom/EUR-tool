// Economic calendar from financecalendar.com (documented API, key sent as X-API-Key).
// Free Developer plan: schedule only (no forecast / previous / actual), next 7 UTC days, max 20 events,
// 100 successful responses per month and 10 per day. So results are cached for hours.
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
  | { ok: true; events: CalendarEvent[]; fetchedAt: string; source: string; cached: boolean; credits: string[]; hasFigures: boolean }
  | { ok: false; reason: "not_configured" | "plan" | "quota" | "request_failed"; message: string };

const BASE = "https://www.financecalendar.com/wp-json/fc/v1";
const TTL_MS = 4 * 60 * 60 * 1000;
const COUNTRY_CCY: Record<string, string> = {
  US: "USD", EU: "EUR", EA: "EUR", DE: "EUR", FR: "EUR", IT: "EUR", ES: "EUR", GB: "GBP", UK: "GBP",
  JP: "JPY", CH: "CHF", CA: "CAD", AU: "AUD", NZ: "NZD", CN: "CNY",
};

type Payload = { events: CalendarEvent[]; fetchedAt: string; credits: string[] };
let mem: { at: number; payload: Payload } | null = null;

function str(v: unknown): string | null {
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : null;
  if (typeof v === "string" && v.trim() !== "") return v.trim();
  return null;
}
function impactOf(v: unknown): Impact {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  return s === "high" ? "high" : s === "medium" ? "medium" : s === "low" ? "low" : "unknown";
}
function parseTime(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function parseEvents(body: unknown): Payload | null {
  const rows = Array.isArray(body) ? body : typeof body === "object" && body !== null && Array.isArray((body as Record<string, unknown>).events) ? ((body as Record<string, unknown>).events as unknown[]) : null;
  if (!rows) return null;
  const events: CalendarEvent[] = [];
  const credits = new Set<string>();
  rows.forEach((row, i) => {
    if (typeof row !== "object" || row === null) return;
    const r = row as Record<string, unknown>;
    const name = str(r.name) ?? str(r.title) ?? str(r.event);
    if (!name) return;
    const country = (str(r.country) ?? "").toUpperCase();
    const currency = (str(r.currency) ?? COUNTRY_CCY[country] ?? "").toUpperCase();
    const allDay = r.all_day === true;
    const lic = r.source_license;
    if (typeof lic === "object" && lic !== null) {
      const a = str((lic as Record<string, unknown>).attribution);
      if (a) credits.add(a);
    }
    events.push({
      id: String(str(r.event_id) ?? str(r.id) ?? i) + "|" + name,
      time: allDay ? null : parseTime(r.release_at_utc),
      country, currency, event: name, impact: impactOf(r.impact),
      previous: str(r.previous) ?? str(r.prior), forecast: str(r.consensus), actual: str(r.actual),
    });
  });
  if (rows.length > 0 && events.length === 0) return null;
  events.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));
  return { events, fetchedAt: new Date().toISOString(), credits: Array.from(credits) };
}

function done(p: Payload, cached: boolean): CalendarResult {
  return { ok: true, events: p.events, fetchedAt: p.fetchedAt, source: "financecalendar.com", cached, credits: p.credits, hasFigures: p.events.some((e) => e.forecast !== null || e.previous !== null || e.actual !== null) };
}

export async function getEconomicCalendar(): Promise<CalendarResult> {
  const key = process.env.FC_API_KEY;
  if (!key) return { ok: false, reason: "not_configured", message: "FC_API_KEY is not set." };

  if (mem && Date.now() - mem.at < TTL_MS) return done(mem.payload, true);

  // Shared edge cache (survives server restarts) to protect the free daily allowance.
  const edge = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const cacheReq = new Request("https://vantage.internal/financecalendar/high-7d");
  try {
    const hit = edge ? await edge.match(cacheReq) : undefined;
    if (hit) {
      const p = (await hit.json()) as Payload;
      if (Array.isArray(p.events)) { mem = { at: Date.now(), payload: p }; return done(p, true); }
    }
  } catch { /* cache is best effort */ }

  try {
    const res = await fetch(BASE + "/calendar?limit=20&impact=high", { headers: { "X-API-Key": key, accept: "application/json" }, cache: "no-store" });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const b = (body ?? {}) as Record<string, unknown>;
      const msg = String(str(b.message) ?? str(b.error) ?? "HTTP " + res.status).slice(0, 220);
      if (res.status === 429) return { ok: false, reason: "quota", message: "financecalendar.com allowance reached (free plan: 10 per day, 100 per month). " + msg };
      if (res.status === 401 || res.status === 403) return { ok: false, reason: "plan", message: "financecalendar.com rejected the key or plan: " + msg };
      return { ok: false, reason: "request_failed", message: "financecalendar.com: " + msg };
    }
    const p = parseEvents(body);
    if (!p) return { ok: false, reason: "request_failed", message: "financecalendar.com returned data in a format this page does not recognise." };
    mem = { at: Date.now(), payload: p };
    try {
      if (edge) await edge.put(cacheReq, new Response(JSON.stringify(p), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + TTL_MS / 1000 } }));
    } catch { /* ignore */ }
    return done(p, false);
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach financecalendar.com." };
  }
}

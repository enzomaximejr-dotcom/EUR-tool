"use client";

import { useEffect, useMemo, useState } from "react";
import Panel from "./Panel";

type Ev = {
  id: string; time: number | null; country: string; currency: string; event: string;
  impact: "high" | "medium" | "low" | "unknown"; previous: string | null; forecast: string | null; actual: string | null;
};

const ZONES: [string, string][] = [["Africa/Kigali", "Kigali (CAT)"], ["UTC", "UTC"], ["Europe/London", "London"], ["America/New_York", "New York"]];
const dash = (v: string | null) => (v === null ? "–" : v);

function fmt(ms: number | null, tz: string): string {
  if (ms === null) return "time n/a";
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms);
}
function countdown(ms: number, now: number): string {
  const s = Math.floor((ms - now) / 1000);
  if (s <= 0) return "now";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return (d ? d + "d " : "") + (h || d ? h + "h " : "") + m + "m";
}
const badge = (i: Ev["impact"]) =>
  i === "high" ? "bg-red-600 text-white" : i === "medium" ? "bg-amber-500 text-black" : i === "low" ? "bg-neutral-700 text-neutral-200" : "bg-neutral-800 text-neutral-400";

export default function CalendarView({ events, fetchedAt, source }: { events: Ev[]; fetchedAt: string; source: string }) {
  const [tz, setTz] = useState("Africa/Kigali");
  const [impact, setImpact] = useState("all");
  const [ccy, setCcy] = useState("all");
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const currencies = useMemo(() => Array.from(new Set(events.map((e) => e.currency).filter(Boolean))).sort(), [events]);
  const shown = events.filter((e) => (impact === "all" || e.impact === impact) && (ccy === "all" || e.currency === ccy));
  const next = now === null ? undefined : events.find((e) => e.impact === "high" && e.time !== null && e.time > now);

  return (
    <div className="flex flex-col gap-3">
      {next && next.time !== null && now !== null ? (
        <Panel title="Next high-impact event">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="rounded bg-red-600 px-2 py-1 text-xs font-bold text-white">HIGH</span>
            <span className="text-neutral-200">{next.currency} {next.event}</span>
            <span className="text-neutral-400">{fmt(next.time, tz)}</span>
            <span className="font-bold text-amber-400">in {countdown(next.time, now)}</span>
          </div>
        </Panel>
      ) : null}

      <Panel title="Filters">
        <div className="flex flex-wrap gap-2">
          <label className="text-xs text-neutral-400">Timezone
            <select value={tz} onChange={(e) => setTz(e.target.value)} className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              {ZONES.map(([z, l]) => <option key={z} value={z}>{l}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-400">Impact
            <select value={impact} onChange={(e) => setImpact(e.target.value)} className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              <option value="all">All</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </select>
          </label>
          <label className="text-xs text-neutral-400">Currency
            <select value={ccy} onChange={(e) => setCcy(e.target.value)} className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              <option value="all">All</option>
              {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
      </Panel>

      <Panel title={"Events (" + shown.length + ")"}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] text-left text-sm">
            <thead className="text-xs uppercase text-neutral-500">
              <tr>
                <th className="py-2 pr-3">When</th><th className="py-2 pr-3">Ccy</th><th className="py-2 pr-3">Impact</th><th className="py-2 pr-3">Event</th>
                <th className="py-2 pr-3 text-right">Previous</th><th className="py-2 pr-3 text-right">Forecast</th><th className="py-2 pr-3 text-right">Actual</th><th className="py-2 text-right">Countdown</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => {
                const past = now !== null && e.time !== null && e.time <= now;
                return (
                  <tr key={e.id} className={"border-t border-neutral-800 " + (e.impact === "high" ? "bg-red-950/30" : "")}>
                    <td className="whitespace-nowrap py-2 pr-3 text-neutral-300">{fmt(e.time, tz)}</td>
                    <td className="py-2 pr-3 text-neutral-200">{e.currency || e.country || "–"}</td>
                    <td className="py-2 pr-3"><span className={"rounded px-2 py-0.5 text-xs font-bold " + badge(e.impact)}>{e.impact === "unknown" ? "n/a" : e.impact.toUpperCase()}</span></td>
                    <td className={"py-2 pr-3 " + (e.impact === "high" ? "font-semibold text-neutral-100" : "text-neutral-300")}>{e.event}</td>
                    <td className="py-2 pr-3 text-right text-neutral-400">{dash(e.previous)}</td>
                    <td className="py-2 pr-3 text-right text-neutral-400">{dash(e.forecast)}</td>
                    <td className={"py-2 pr-3 text-right " + (e.actual !== null ? "font-bold text-neutral-100" : "text-neutral-600")}>{e.actual !== null ? e.actual : past ? "awaiting" : "–"}</td>
                    <td className="py-2 text-right text-xs text-neutral-500">{e.time === null || now === null ? "" : past ? "released" : countdown(e.time, now)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {shown.length === 0 ? <p className="mt-2 text-sm text-neutral-500">No events match these filters.</p> : null}
      </Panel>

      <p className="text-xs text-neutral-600">
        Source: {source} (not Forex Factory). Fetched {new Date(fetchedAt).toLocaleString("en-GB", { timeZone: "Africa/Kigali", dateStyle: "medium", timeStyle: "short" })} Kigali time; cached for several hours.
        Times are converted assuming the provider reports UTC. Check one known release against a second source before relying on the timing. Educational information, not financial advice.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import Panel from "./Panel";
import { formatKigali } from "../lib/format";
import type { ScanResult } from "../lib/analysis";

type Item = { symbol: string; scan: ScanResult; lastCandle: number };
type Api = { items: Item[]; errors: Record<string, string>; tf: string; source: string; scannedAt: string; capped: boolean };

const TFS = ["5m", "15m", "30m", "1h", "2h", "4h", "1d"];
const DEFAULT = "EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/CAD, BTC/USD";
const LABEL: Record<string, string> = {
  strong_bullish: "Strong bullish", strong_bearish: "Strong bearish", emerging: "Emerging trend", weakening: "Weakening trend",
  possible_reversal: "Possible reversal", consolidation: "Consolidation", breakout_up: "Breakout up", breakout_down: "Breakout down",
  high_momentum: "High momentum", none: "No clear setup",
};
const tone = (d: string) => (d === "bullish" ? "text-green-400" : d === "bearish" ? "text-red-400" : "text-neutral-400");
const fx = (v: number | null | undefined, d = 1) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "n/a");

export default function ScannerView() {
  const [symbols, setSymbols] = useState(DEFAULT);
  const [tf, setTf] = useState("1h");
  const [dir, setDir] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Api | null>(null);

  async function run() {
    setLoading(true); setError(null); setRes(null);
    try {
      const r = await fetch("/api/scan?tf=" + tf + "&symbols=" + encodeURIComponent(symbols), { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) setError(typeof j.error === "string" ? j.error : "Scan failed.");
      else setRes(j as Api);
    } catch {
      setError("Could not reach the scanner service.");
    } finally {
      setLoading(false);
    }
  }

  const shown = res ? res.items.filter((i) => dir === "all" || i.scan.direction === dir) : [];

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Scan settings">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[16rem] flex-1 text-xs text-neutral-400">
            Symbols (comma separated, max 8)
            <input value={symbols} onChange={(e) => setSymbols(e.target.value)}
              className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200" />
          </label>
          <label className="text-xs text-neutral-400">
            Timeframe
            <select value={tf} onChange={(e) => setTf(e.target.value)} className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              {TFS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-400">
            Direction
            <select value={dir} onChange={(e) => setDir(e.target.value)} className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              <option value="all">All</option><option value="bullish">Bullish</option><option value="bearish">Bearish</option><option value="neutral">Neutral</option>
            </select>
          </label>
          <button onClick={run} disabled={loading} className="rounded bg-green-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50">
            {loading ? "Scanning..." : "SCAN"}
          </button>
        </div>
        <p className="mt-2 text-xs text-neutral-600">
          The free Twelve Data plan allows 8 requests per minute, so a scan covers up to 8 symbols. Wait a minute before scanning again with different symbols.
        </p>
      </Panel>

      {error ? (
        <Panel title="Data unavailable">
          <div className="flex items-center gap-2 text-sm text-neutral-400"><span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" /><span>{error}</span></div>
        </Panel>
      ) : null}

      {res ? (
        <Panel title={"Results (" + res.tf + ")"}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">#</th><th className="py-2 pr-3">Symbol</th><th className="py-2 pr-3">Setup</th>
                  <th className="py-2 pr-3">Direction</th><th className="py-2 pr-3 text-right">Strength</th><th className="py-2 pr-3 text-right">ADX</th>
                  <th className="py-2 pr-3 text-right">Data quality</th><th className="py-2">Why</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i, n) => (
                  <tr key={i.symbol} className="border-t border-neutral-800 align-top">
                    <td className="py-2 pr-3 text-neutral-500">{n + 1}</td>
                    <td className="py-2 pr-3 text-neutral-200">{i.symbol}</td>
                    <td className="py-2 pr-3 text-neutral-300">{LABEL[i.scan.primary] ?? i.scan.primary}
                      {i.scan.tags.length > 1 ? <div className="text-xs text-neutral-500">{i.scan.tags.slice(1).map((t) => LABEL[t] ?? t).join(", ")}</div> : null}
                    </td>
                    <td className={"py-2 pr-3 " + tone(i.scan.direction)}>{i.scan.direction}</td>
                    <td className="py-2 pr-3 text-right text-neutral-200">{i.scan.trendStrength}</td>
                    <td className="py-2 pr-3 text-right text-neutral-400">{fx(i.scan.adx)}</td>
                    <td className="py-2 pr-3 text-right text-neutral-400">{Math.round(i.scan.quality.score * 100)}%{i.scan.quality.reasons.length ? <div className="text-xs text-amber-400">{i.scan.quality.reasons.join("; ")}</div> : null}</td>
                    <td className="py-2 text-xs text-neutral-500">{i.scan.reasons.join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length === 0 ? <p className="mt-2 text-sm text-neutral-500">No results match this filter.</p> : null}
          {Object.keys(res.errors).length > 0 ? (
            <p className="mt-2 text-xs text-amber-400">Not scanned: {Object.entries(res.errors).map(([k, v]) => k + " (" + v + ")").join("; ")}</p>
          ) : null}
          {res.capped ? <p className="mt-2 text-xs text-amber-400">Only the first 8 symbols were scanned.</p> : null}
          <p className="mt-3 text-xs text-neutral-600">
            Source: {res.source} candles, scanned {formatKigali(res.scannedAt)} (Africa/Kigali). Strength = trend score x 100 (EMA and DI alignment scaled by ADX).
            Ranking = strength x data quality, so thin or stale data ranks lower. A "strong" label needs 200+ bars, ADX 25+ and non-opposing market structure.
            These are technical readings, not predictions or financial advice.
          </p>
        </Panel>
      ) : null}
    </div>
  );
}

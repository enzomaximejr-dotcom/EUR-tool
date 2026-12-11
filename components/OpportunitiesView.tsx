"use client";

import { useState } from "react";
import Panel from "./Panel";
import { SIGNALS } from "../lib/signals";
import { formatKigali } from "../lib/format";
import type { SignalResult } from "../lib/analysis";

type Item = { symbol: string; result: SignalResult };
type Api = { items: Item[]; errors: Record<string, string>; tf: string; source: string; scannedAt: string; capped: boolean };

const TFS = ["5m", "15m", "30m", "1h", "2h", "4h", "1d"];
const DEFAULT = "EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/CAD, BTC/USD";
const FIAT = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"];
// Order required by the spec: Extreme Buy, Buy, Wait, Sell, Extreme Sell
const ORDER = ["EXTREME_BUY", "BUY", "WAIT", "SELL", "EXTREME_SELL"];

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function category(symbol: string): string {
  const parts = symbol.split("/");
  return parts.length === 2 && FIAT.includes(parts[0]) && FIAT.includes(parts[1]) ? "Forex" : "Other";
}

function px(v: number | null | undefined, symbol: string): string {
  if (!isNum(v)) return "n/a";
  if (symbol.includes("JPY")) return v.toFixed(3);
  return v >= 100 ? v.toFixed(2) : v >= 1 ? v.toFixed(5) : v.toFixed(6);
}

function ageText(ms: number | null | undefined): string {
  if (!isNum(ms)) return "n/a";
  const min = Math.round(ms / 60000);
  return min < 120 ? min + " min" : Math.round(min / 60) + " h";
}

export default function OpportunitiesView() {
  const [symbols, setSymbols] = useState(DEFAULT);
  const [tf, setTf] = useState("1h");
  const [sort, setSort] = useState("strength");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Api | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    setRes(null);
    try {
      const r = await fetch("/api/opportunities?tf=" + tf + "&symbols=" + encodeURIComponent(symbols), { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) setError(typeof j.error === "string" ? j.error : "Request failed.");
      else setRes(j as Api);
    } catch {
      setError("Could not reach the opportunities service.");
    } finally {
      setLoading(false);
    }
  }

  function sorted(list: Item[]): Item[] {
    const copy = [...list];
    if (sort === "confidence") copy.sort((a, b) => (b.result.confidence ?? -1) - (a.result.confidence ?? -1));
    else if (sort === "symbol") copy.sort((a, b) => a.symbol.localeCompare(b.symbol));
    else if (sort === "category") copy.sort((a, b) => category(a.symbol).localeCompare(category(b.symbol)) || a.symbol.localeCompare(b.symbol));
    else copy.sort((a, b) => (b.result.strength ?? -1) - (a.result.strength ?? -1));
    return copy;
  }

  const box = "mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200";

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Settings">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[16rem] flex-1 text-xs text-neutral-400">
            Symbols (comma separated, max 8)
            <input value={symbols} onChange={(e) => setSymbols(e.target.value)} className={box + " w-full"} />
          </label>
          <label className="text-xs text-neutral-400">
            Timeframe
            <select value={tf} onChange={(e) => setTf(e.target.value)} className={box}>
              {TFS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-neutral-400">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={box}>
              <option value="strength">Strongest trend</option>
              <option value="confidence">Highest confidence</option>
              <option value="category">Asset category</option>
              <option value="symbol">Symbol</option>
            </select>
          </label>
          <button
            onClick={run}
            disabled={loading}
            className="rounded bg-green-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50"
          >
            {loading ? "Analysing..." : "FIND OPPORTUNITIES"}
          </button>
        </div>
        <p className="mt-2 text-xs text-neutral-600">
          Uses 1 Twelve Data request per symbol (8 per minute on the free plan). This page analyses one timeframe only and does
          not fetch higher timeframes, so it cannot confirm the EXTREME levels. For a full multi-timeframe check, open Signal
          Analysis.
        </p>
      </Panel>

      {error ? (
        <Panel title="Data unavailable">
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
            <span>{error}</span>
          </div>
        </Panel>
      ) : null}

      {res ? (
        <>
          {ORDER.map((key) => {
            const level = SIGNALS.find((s) => s.key === key);
            const list = sorted(res.items.filter((i) => i.result.signal === key));
            return (
              <Panel key={key} title={(level ? level.label : key) + " (" + list.length + ")"}>
                {list.length === 0 ? (
                  <p className="text-sm text-neutral-600">No symbols at this level.</p>
                ) : (
                  <div className="space-y-2">
                    {list.map((i) => {
                      const r = i.result;
                      return (
                        <div key={i.symbol} className="rounded border border-neutral-800 p-2">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className={"rounded px-2 py-0.5 text-xs font-bold " + (level ? level.badge : "")}>{level ? level.label : key}</span>
                            <span className="text-sm font-semibold text-neutral-100">{i.symbol}</span>
                            <span className="text-xs text-neutral-500">{category(i.symbol)}</span>
                            <span className="text-sm text-neutral-300">Price {px(r.indicators?.close, i.symbol)}</span>
                            <span className="text-xs text-neutral-400">Timeframe {r.timeframe}</span>
                            <span className="text-xs text-neutral-400">Trend strength {isNum(r.strength) ? r.strength : "n/a"}</span>
                            <span className="text-xs text-neutral-400">
                              Confidence {isNum(r.confidence) ? Math.round(r.confidence * 100) + "%" : "n/a"} (heuristic)
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-neutral-500">
                            Last candle closed {isNum(r.lastCandleCloseTime) ? formatKigali(new Date(r.lastCandleCloseTime).toISOString()) : "n/a"} (Kigali),
                            {" "}
                            {ageText(r.ageMs)} ago. Source: {r.source}.
                            {r.stale ? " Data may be stale." : ""}
                          </div>
                          {r.waitReason ? <div className="mt-1 text-xs text-amber-400">Why wait: {r.waitReason}</div> : null}
                          {r.extremeBlockedBy.length > 0 ? (
                            <div className="mt-1 text-xs text-amber-400">Not extreme because: {r.extremeBlockedBy.join("; ")}</div>
                          ) : null}
                          <details className="mt-1 text-xs text-neutral-400">
                            <summary className="cursor-pointer text-neutral-500">Evidence for and against</summary>
                            <div className="mt-1 grid gap-2 md:grid-cols-2">
                              <div>
                                <div className="font-semibold text-green-400">Supporting</div>
                                {r.supporting.length ? (
                                  <ul className="list-disc pl-4">{r.supporting.map((s) => <li key={s}>{s}</li>)}</ul>
                                ) : (
                                  <p className="text-neutral-600">None strong enough to list.</p>
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-red-400">Conflicting or not confirming</div>
                                {r.conflicting.length ? (
                                  <ul className="list-disc pl-4">{r.conflicting.map((s) => <li key={s}>{s}</li>)}</ul>
                                ) : (
                                  <p className="text-neutral-600">None found.</p>
                                )}
                              </div>
                            </div>
                            {r.warnings.length ? (
                              <ul className="mt-1 list-disc pl-4 text-neutral-500">{r.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                            ) : null}
                          </details>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>
            );
          })}

          {res.items.some((i) => i.result.signal === null) ? (
            <Panel title="No signal (not enough data)">
              <ul className="list-disc pl-4 text-sm text-neutral-400">
                {res.items
                  .filter((i) => i.result.signal === null)
                  .map((i) => (
                    <li key={i.symbol}>
                      {i.symbol}: {i.result.waitReason ?? "insufficient data"}
                    </li>
                  ))}
              </ul>
            </Panel>
          ) : null}

          {Object.keys(res.errors).length > 0 ? (
            <p className="text-xs text-amber-400">
              Not analysed: {Object.entries(res.errors).map(([k, v]) => k + " (" + v + ")").join("; ")}
            </p>
          ) : null}
          {res.capped ? <p className="text-xs text-amber-400">Only the first 8 symbols were analysed.</p> : null}

          <p className="text-xs text-neutral-600">
            Source: {res.source} candles, analysed {formatKigali(res.scannedAt)} (Africa/Kigali) on the {res.tf} timeframe. Trend
            strength is the size of the weighted evidence score (0 to 100). Confidence is a heuristic, not a calibrated
            probability. Volume, economic calendar and sentiment inputs are excluded until those sources are connected. These are
            technical readings, not predictions or financial advice.
          </p>
        </>
      ) : null}
    </div>
  );
}

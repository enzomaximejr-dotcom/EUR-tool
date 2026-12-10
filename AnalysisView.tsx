"use client";

import { useState } from "react";
import Panel from "./Panel";
import { SIGNALS } from "../lib/signals";
import { formatKigali } from "../lib/format";
import type { Alignment, SignalResult, TfAnalysis } from "../lib/analysis";

type ApiData = {
  perTimeframe: TfAnalysis[];
  alignment: Alignment;
  signal: SignalResult;
  data: { source: string; symbol: string; requested: string; loaded: string[]; errors: Record<string, string>; fetchedAt: string | null; droppedForming: boolean };
};

const TFS = ["1m", "5m", "15m", "30m", "1h", "2h", "4h", "1d", "1w"];
const fx = (v: number | null | undefined, d = 2) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "n/a");
const when = (ms: number | null) => (ms === null ? "n/a" : formatKigali(new Date(ms).toISOString()));
const tone = (d: string) => (d === "bullish" ? "text-green-400" : d === "bearish" ? "text-red-400" : "text-neutral-400");

function List({ title, items, cls }: { title: string; items: string[]; cls: string }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3">
      <div className="text-xs font-semibold uppercase text-neutral-500">{title}</div>
      <ul className={"mt-1 space-y-1 text-sm " + cls}>
        {items.map((x, i) => <li key={i}>{x}</li>)}
      </ul>
    </div>
  );
}

export default function AnalysisView() {
  const [symbol, setSymbol] = useState("EUR/USD");
  const [tf, setTf] = useState("1h");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<ApiData | null>(null);

  async function run() {
    setLoading(true); setError(null); setRes(null);
    try {
      const r = await fetch("/api/analysis?symbol=" + encodeURIComponent(symbol.trim()) + "&tf=" + tf, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) setError(typeof j.error === "string" ? j.error : "Request failed.");
      else setRes(j as ApiData);
    } catch {
      setError("Could not reach the analysis service.");
    } finally {
      setLoading(false);
    }
  }

  const s = res?.signal;
  const level = s?.signal ? SIGNALS.find((x) => x.key === s.signal) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Choose market">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-neutral-400">
            Symbol
            <input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="EUR/USD"
              className="mt-1 block w-40 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200" />
          </label>
          <label className="text-xs text-neutral-400">
            Timeframe
            <select value={tf} onChange={(e) => setTf(e.target.value)}
              className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
              {TFS.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <button onClick={run} disabled={loading || symbol.trim() === ""}
            className="rounded bg-green-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50">
            {loading ? "Analysing..." : "ANALYSE"}
          </button>
        </div>
        <p className="mt-2 text-xs text-neutral-600">Examples: EUR/USD, GBP/USD, BTC/USD, XAU/USD, AAPL. Which symbols work depends on your Twelve Data plan.</p>
      </Panel>

      {error ? (
        <Panel title="Data unavailable">
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" /><span>{error}</span>
          </div>
          <p className="mt-2 text-xs text-neutral-600">No signal is shown rather than guessing.</p>
        </Panel>
      ) : null}

      {res && s ? (
        <>
          <Panel title="Signal">
            {s.status === "insufficient_data" || !s.signal ? (
              <>
                <div className="rounded bg-neutral-800 px-3 py-2 text-sm font-bold text-neutral-400">NO SIGNAL</div>
                <p className="mt-2 text-sm text-neutral-500">{s.waitReason}</p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span className={"rounded px-3 py-2 text-sm font-bold " + (level?.badge ?? "")}>{level?.label ?? s.signal}</span>
                  <span className="text-sm text-neutral-400">{res.data.symbol} · {s.timeframe}</span>
                  <span className="text-sm text-neutral-400">Strength {s.strength}/100</span>
                  <span className="text-sm text-neutral-400">
                    Confidence {s.confidence === null ? "n/a (WAIT)" : Math.round(s.confidence * 100) + "%"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-neutral-600">Strength and confidence are heuristic scores from this engine. They are not calibrated probabilities.</p>
                {s.waitReason ? <p className="mt-2 text-sm text-amber-400">{s.waitReason}</p> : null}
                {s.extremeBlockedBy.length > 0 ? (
                  <p className="mt-2 text-sm text-neutral-400">Not EXTREME because: {s.extremeBlockedBy.join("; ")}.</p>
                ) : null}
                <List title="Supporting evidence" items={s.supporting} cls="text-green-300" />
                <List title="Conflicting evidence" items={s.conflicting} cls="text-red-300" />
              </>
            )}
            <List title="Warnings" items={[...s.warnings, ...(res.data.droppedForming ? ["The still-forming candle was excluded; only closed candles are analysed."] : [])]} cls="text-amber-300" />
            <div className="mt-3 text-sm text-neutral-400">
              Nearest support: {fx(s.levels.support, 5)} · Nearest resistance: {fx(s.levels.resistance, 5)}
            </div>
          </Panel>

          <Panel title="Multi-timeframe alignment">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-left text-sm">
                <thead className="text-xs uppercase text-neutral-500">
                  <tr><th className="py-1 pr-3">Timeframe</th><th className="py-1 pr-3">Direction</th><th className="py-1 pr-3 text-right">Score</th><th className="py-1 pr-3 text-right">ADX</th><th className="py-1 pr-3">Structure</th><th className="py-1 text-right">Bars</th></tr>
                </thead>
                <tbody>
                  {res.perTimeframe.map((t) => (
                    <tr key={t.tf} className="border-t border-neutral-800">
                      <td className="py-1 pr-3 text-neutral-200">{t.tf}</td>
                      <td className={"py-1 pr-3 " + tone(t.direction)}>{t.direction === "insufficient_data" ? "no data" : t.direction}</td>
                      <td className="py-1 pr-3 text-right text-neutral-400">{fx(t.score)}</td>
                      <td className="py-1 pr-3 text-right text-neutral-400">{fx(t.adx, 1)}</td>
                      <td className="py-1 pr-3 text-neutral-400">{t.structure ?? "n/a"}</td>
                      <td className="py-1 text-right text-neutral-500">{t.bars}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-neutral-300">{res.alignment.summary}</p>
            {Object.keys(res.data.errors).length > 0 ? (
              <p className="mt-2 text-xs text-amber-400">
                Not loaded: {Object.entries(res.data.errors).map(([k, v]) => k + " (" + v + ")").join("; ")}
              </p>
            ) : null}
          </Panel>

          <Panel title="Data and methodology">
            <div className="space-y-1 text-sm text-neutral-400">
              <div>Source: {res.data.source} (candle data, not a live tick stream)</div>
              <div>Last closed candle: {when(s.lastCandleTime)} (Africa/Kigali){s.stale ? " · STALE" : ""}</div>
              <div>Fetched: {res.data.fetchedAt ? formatKigali(res.data.fetchedAt) : "n/a"} · Bars used: {s.barsUsed}</div>
            </div>
            <div className="mt-3 text-xs font-semibold uppercase text-neutral-500">Score components</div>
            <ul className="mt-1 space-y-1 text-xs text-neutral-500">
              {s.components.map((c) => (
                <li key={c.name}>{c.name} (weight {c.weight}): {c.score === null ? "excluded, " : fx(c.score) + ", "}{c.detail}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-neutral-600">{s.methodology}</p>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

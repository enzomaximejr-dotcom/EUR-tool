"use client";

import { useEffect, useRef, useState } from "react";
import Panel from "./Panel";
import { SIGNALS } from "../lib/signals";
import { formatKigali } from "../lib/format";
import type { Alignment, SignalResult, TfAnalysis } from "../lib/analysis";

// VANTAGE symbol -> TradingView symbol
const MARKETS: { label: string; symbol: string; tv: string }[] = [
  { label: "EUR/USD", symbol: "EUR/USD", tv: "FX:EURUSD" },
  { label: "GBP/USD", symbol: "GBP/USD", tv: "FX:GBPUSD" },
  { label: "USD/JPY", symbol: "USD/JPY", tv: "FX:USDJPY" },
  { label: "AUD/USD", symbol: "AUD/USD", tv: "FX:AUDUSD" },
  { label: "USD/CAD", symbol: "USD/CAD", tv: "FX:USDCAD" },
  { label: "USD/CHF", symbol: "USD/CHF", tv: "FX:USDCHF" },
  { label: "Gold XAU/USD", symbol: "XAU/USD", tv: "OANDA:XAUUSD" },
  { label: "Bitcoin BTC/USD", symbol: "BTC/USD", tv: "BITSTAMP:BTCUSD" },
  { label: "Ethereum ETH/USD", symbol: "ETH/USD", tv: "BITSTAMP:ETHUSD" },
];
const TFS: { key: string; tv: string }[] = [
  { key: "5m", tv: "5" }, { key: "15m", tv: "15" }, { key: "30m", tv: "30" }, { key: "1h", tv: "60" },
  { key: "2h", tv: "120" }, { key: "4h", tv: "240" }, { key: "1d", tv: "D" },
];

type Api = { perTimeframe: TfAnalysis[]; alignment: Alignment; signal: SignalResult; data: { source: string; fetchedAt: string | null; droppedForming: boolean } };
const fx = (v: number | null | undefined, d = 2) => (typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "n/a");
const tone = (d: string) => (d === "bullish" ? "text-green-400" : d === "bearish" ? "text-red-400" : "text-neutral-400");

function TradingViewChart({ symbol, interval }: { symbol: string; interval: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = "";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.height = "100%";
    widget.style.width = "100%";
    el.appendChild(widget);
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    s.async = true;
    s.innerHTML = JSON.stringify({
      autosize: true, symbol, interval, timezone: "Africa/Kigali", theme: "dark", style: "1", locale: "en",
      allow_symbol_change: true, support_host: "https://www.tradingview.com",
    });
    el.appendChild(s);
    return () => { el.innerHTML = ""; };
  }, [symbol, interval]);
  return <div ref={ref} className="tradingview-widget-container h-[520px] w-full" />;
}

export default function DashboardClient() {
  const [mi, setMi] = useState(0);
  const [tfKey, setTfKey] = useState("1h");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Api | null>(null);

  const market = MARKETS[mi];
  const tf = TFS.find((t) => t.key === tfKey) ?? TFS[3];
  const tvUrl = "https://www.tradingview.com/chart/?symbol=" + encodeURIComponent(market.tv) + "&interval=" + tf.tv;

  async function analyse() {
    setLoading(true); setError(null); setRes(null);
    try {
      const r = await fetch("/api/analysis?symbol=" + encodeURIComponent(market.symbol) + "&tf=" + tfKey, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) setError(typeof j.error === "string" ? j.error : "Request failed.");
      else setRes(j as Api);
    } catch {
      setError("Could not reach the analysis service.");
    } finally {
      setLoading(false);
    }
  }

  const s = res?.signal;
  const level = s?.signal ? SIGNALS.find((x) => x.key === s.signal) : undefined;

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <Panel title="Chart">
          <div className="mb-3 flex flex-wrap items-end gap-2">
            <label className="text-xs text-neutral-400">Market
              <select value={mi} onChange={(e) => { setMi(Number(e.target.value)); setRes(null); setError(null); }}
                className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
                {MARKETS.map((m, i) => <option key={m.symbol} value={i}>{m.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-neutral-400">Timeframe
              <select value={tfKey} onChange={(e) => { setTfKey(e.target.value); setRes(null); setError(null); }}
                className="mt-1 block rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
                {TFS.map((t) => <option key={t.key} value={t.key}>{t.key}</option>)}
              </select>
            </label>
            <a href={tvUrl} target="_blank" rel="noopener noreferrer"
              className="ml-auto rounded bg-green-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-green-500">OPEN IN TRADINGVIEW</a>
          </div>
          <TradingViewChart symbol={market.tv} interval={tf.tv} />
          <p className="mt-2 text-xs text-neutral-600">
            Chart by <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline hover:text-green-400">TradingView</a>.
            The chart uses TradingView&apos;s own data feed and cannot share it with VANTAGE. The signal on the right is calculated separately from Twelve Data candles.
            Use the chart&apos;s own toolbar for drawing tools and indicators.
          </p>
        </Panel>

        <Panel title="Multi-timeframe alignment">
          {res ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[26rem] text-left text-sm">
                  <thead className="text-xs uppercase text-neutral-500">
                    <tr><th className="py-1 pr-3">Timeframe</th><th className="py-1 pr-3">Direction</th><th className="py-1 pr-3 text-right">Score</th><th className="py-1 pr-3 text-right">ADX</th><th className="py-1">Structure</th></tr>
                  </thead>
                  <tbody>
                    {res.perTimeframe.map((t) => (
                      <tr key={t.tf} className="border-t border-neutral-800">
                        <td className="py-1 pr-3 text-neutral-200">{t.tf}</td>
                        <td className={"py-1 pr-3 " + tone(t.direction)}>{t.direction === "insufficient_data" ? "no data" : t.direction}</td>
                        <td className="py-1 pr-3 text-right text-neutral-400">{fx(t.score)}</td>
                        <td className="py-1 pr-3 text-right text-neutral-400">{fx(t.adx, 1)}</td>
                        <td className="py-1 text-neutral-400">{t.structure ?? "n/a"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-sm text-neutral-300">{res.alignment.summary}</p>
            </>
          ) : (
            <p className="text-sm text-neutral-500">Press ANALYSE SIGNAL to calculate the timeframe alignment for {market.label}.</p>
          )}
        </Panel>
      </div>

      <aside className="flex min-w-0 flex-col gap-3">
        <Panel title="Trading signal">
          <button onClick={analyse} disabled={loading} className="mb-3 w-full rounded bg-green-600 px-3 py-2 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50">
            {loading ? "Analysing..." : "ANALYSE SIGNAL (" + market.label + ", " + tfKey + ")"}
          </button>
          {error ? (
            <div className="flex items-start gap-2 text-sm text-neutral-400"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500" aria-hidden="true" /><span>{error}</span></div>
          ) : null}
          {s ? (
            s.status === "insufficient_data" || !s.signal ? (
              <>
                <div className="rounded bg-neutral-800 px-3 py-2 text-sm font-bold text-neutral-400">NO SIGNAL</div>
                <p className="mt-2 text-xs text-neutral-500">{s.waitReason}</p>
              </>
            ) : (
              <div className="space-y-2">
                <div className={"rounded px-3 py-2 text-sm font-bold " + (level?.badge ?? "")}>{level?.label ?? s.signal}</div>
                <div className="text-xs text-neutral-400">Strength {s.strength}/100 · Confidence {s.confidence === null ? "n/a (WAIT)" : Math.round(s.confidence * 100) + "%"} (heuristic)</div>
                {s.waitReason ? <p className="text-xs text-amber-400">{s.waitReason}</p> : null}
                {s.extremeBlockedBy.length > 0 ? <p className="text-xs text-neutral-500">Not EXTREME because: {s.extremeBlockedBy.join("; ")}.</p> : null}
                {s.supporting.length > 0 ? <ul className="space-y-0.5 text-xs text-green-300">{s.supporting.slice(0, 4).map((x, n) => <li key={n}>+ {x}</li>)}</ul> : null}
                {s.conflicting.length > 0 ? <ul className="space-y-0.5 text-xs text-red-300">{s.conflicting.slice(0, 4).map((x, n) => <li key={n}>− {x}</li>)}</ul> : null}
                {s.warnings.length > 0 ? <p className="text-xs text-amber-500">{s.warnings.slice(0, 3).join(" | ")}</p> : null}
                <div className="text-xs text-neutral-400">Support {fx(s.levels.support, 5)} · Resistance {fx(s.levels.resistance, 5)}</div>
                <div className="text-xs text-neutral-600">
                  Source: {res?.data.source} · last closed candle {s.lastCandleTime ? formatKigali(new Date(s.lastCandleTime).toISOString()) : "n/a"} (Kigali){s.stale ? " · STALE" : ""} · {s.barsUsed} bars
                </div>
              </div>
            )
          ) : !error ? (
            <>
              <div className="rounded bg-neutral-800 px-3 py-2 text-sm font-bold text-neutral-400">NO SIGNAL</div>
              <p className="mt-2 text-xs text-neutral-600">A signal is calculated on request from real candles, with source, timestamp, methodology and conflicting evidence. It is not a prediction.</p>
            </>
          ) : null}
        </Panel>

        <Panel title="Signal scale">
          <div className="space-y-1">
            {SIGNALS.map((x) => (
              <div key={x.key} className={"rounded px-3 py-2 " + x.badge}>
                <div className="text-xs font-bold">{x.label}</div>
                <div className="text-[11px] opacity-80">{x.meaning}</div>
              </div>
            ))}
          </div>
        </Panel>
      </aside>
    </div>
  );
}

"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import Panel from "./Panel";
import { formatKigali } from "../lib/format";

type Series = (number | null)[];
type Bar = { t: number; o: number; h: number; l: number; c: number };
type Api = {
  symbol: string;
  tf: string;
  source: string;
  fetchedAt: string;
  cached: boolean;
  droppedForming: boolean;
  bars: number;
  candles: Bar[];
  ema20: Series;
  ema50: Series;
  ema200: Series;
  rsi: Series;
};

const PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "USD/CAD", "NZD/USD"];
const TFS = ["5m", "15m", "30m", "1h", "2h", "4h", "1d", "1w"];
const TF_MS: Record<string, number> = {
  "5m": 300000,
  "15m": 900000,
  "30m": 1800000,
  "1h": 3600000,
  "2h": 7200000,
  "4h": 14400000,
  "1d": 86400000,
  "1w": 604800000,
};

const rate = (v: number, sym: string) => v.toFixed(sym.includes("JPY") ? 3 : 5);

function linePath(vals: Series, x: (i: number) => number, y: (v: number) => number): string {
  let d = "";
  let pen = false;
  vals.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1) + " ";
    pen = true;
  });
  return d;
}

function timeLabel(ms: number, daily: boolean): string {
  return new Date(ms).toLocaleString(
    "en-GB",
    daily
      ? { timeZone: "Africa/Kigali", day: "2-digit", month: "short" }
      : { timeZone: "Africa/Kigali", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" },
  );
}

export default function PriceChart() {
  const [symbol, setSymbol] = useState("EUR/USD");
  const [tf, setTf] = useState("1h");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Api | null>(null);
  const [s20, setS20] = useState(true);
  const [s50, setS50] = useState(true);
  const [s200, setS200] = useState(false);
  const [sRsi, setSRsi] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/chart?symbol=" + encodeURIComponent(symbol) + "&tf=" + tf, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) {
        setError(typeof j.error === "string" ? j.error : "Could not load the chart.");
        setData(null);
      } else {
        setData(j as Api);
      }
    } catch {
      setError("Could not reach the chart service.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  const tvHref = "https://www.tradingview.com/chart/?symbol=" + encodeURIComponent("FX:" + symbol.replace("/", ""));

  // Geometry
  const W = 900;
  const H = 360;
  const padL = 70;
  const padR = 10;
  const padT = 10;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let body: ReactNode = null;
  if (data && data.candles.length > 0) {
    const cs = data.candles;
    const n = cs.length;
    let min = Infinity;
    let max = -Infinity;
    for (const c of cs) {
      if (c.l < min) min = c.l;
      if (c.h > max) max = c.h;
    }
    const span = max > min ? max - min : Math.abs(max) * 0.01 || 1;
    const lo = min - span * 0.05;
    const hi = max + span * 0.05;
    const y = (p: number) => padT + (1 - (p - lo) / (hi - lo)) * plotH;
    const step = plotW / n;
    const cx = (i: number) => padL + step * i + step / 2;
    const bodyW = Math.max(1, step * 0.65);
    const daily = data.tf === "1d" || data.tf === "1w";

    const grid: number[] = [];
    for (let i = 0; i < 5; i++) grid.push(lo + ((hi - lo) * i) / 4);
    const every = Math.max(1, Math.ceil(n / 6));
    const ticks: number[] = [];
    for (let i = 0; i < n; i += every) ticks.push(i);

    const last = cs[n - 1];
    const closeMs = last.t + (TF_MS[data.tf] ?? 0);
    const ageMin = Math.max(0, Math.round((Date.now() - closeMs) / 60000));
    const stale = Date.now() - closeMs > 2 * (TF_MS[data.tf] ?? 0);

    // RSI panel geometry
    const RH = 110;
    const ry = (v: number) => 8 + (1 - v / 100) * (RH - 16);

    body = (
      <div>
        <svg viewBox={"0 0 " + W + " " + H} className="w-full" role="img" aria-label={"Candlestick chart of " + data.symbol}>
          <defs>
            <clipPath id="vantage-plot">
              <rect x={padL} y={padT} width={plotW} height={plotH} />
            </clipPath>
          </defs>
          {grid.map((p) => (
            <g key={p}>
              <line x1={padL} x2={W - padR} y1={y(p)} y2={y(p)} stroke="#1f2937" strokeWidth={1} />
              <text x={padL - 6} y={y(p) + 4} textAnchor="end" fontSize={11} fill="#737373">
                {rate(p, data.symbol)}
              </text>
            </g>
          ))}
          {ticks.map((i) => (
            <text key={i} x={cx(i)} y={H - 8} textAnchor="middle" fontSize={10} fill="#737373">
              {timeLabel(cs[i].t, daily)}
            </text>
          ))}
          <g clipPath="url(#vantage-plot)">
            {cs.map((c, i) => {
              const up = c.c >= c.o;
              const color = up ? "#22c55e" : "#ef4444";
              const top = y(Math.max(c.o, c.c));
              const bottom = y(Math.min(c.o, c.c));
              return (
                <g key={c.t}>
                  <line x1={cx(i)} x2={cx(i)} y1={y(c.h)} y2={y(c.l)} stroke={color} strokeWidth={1} />
                  <rect x={cx(i) - bodyW / 2} y={top} width={bodyW} height={Math.max(1, bottom - top)} fill={color} />
                </g>
              );
            })}
            {s20 ? <path d={linePath(data.ema20, cx, y)} fill="none" stroke="#f59e0b" strokeWidth={1.5} /> : null}
            {s50 ? <path d={linePath(data.ema50, cx, y)} fill="none" stroke="#38bdf8" strokeWidth={1.5} /> : null}
            {s200 ? <path d={linePath(data.ema200, cx, y)} fill="none" stroke="#a78bfa" strokeWidth={1.5} /> : null}
          </g>
        </svg>

        {sRsi ? (
          <svg viewBox={"0 0 " + W + " " + RH} className="mt-1 w-full" role="img" aria-label="RSI 14">
            {[30, 50, 70].map((v) => (
              <g key={v}>
                <line x1={padL} x2={W - padR} y1={ry(v)} y2={ry(v)} stroke="#1f2937" strokeWidth={1} strokeDasharray={v === 50 ? "0" : "4 4"} />
                <text x={padL - 6} y={ry(v) + 4} textAnchor="end" fontSize={11} fill="#737373">
                  {v}
                </text>
              </g>
            ))}
            <text x={W - padR} y={12} textAnchor="end" fontSize={11} fill="#737373">
              RSI 14
            </text>
            <path d={linePath(data.rsi, cx, ry)} fill="none" stroke="#e5e5e5" strokeWidth={1.5} />
          </svg>
        ) : null}

        <div className="mt-2 space-y-1 text-xs text-neutral-500">
          <div className="flex items-center gap-2">
            <span className={"h-2 w-2 rounded-full " + (stale ? "bg-amber-500" : "bg-green-500")} aria-hidden="true" />
            <span>
              Source: {data.source}. Fetched {formatKigali(data.fetchedAt)} (Africa/Kigali){data.cached ? ", from cache" : ""}.
            </span>
          </div>
          <div>
            Last closed {data.tf} candle: opened {formatKigali(new Date(last.t).toISOString())}, closed {ageMin} min ago.
            Close {rate(last.c, data.symbol)}.
            {stale ? " This data may be stale. If the market is closed (for example at weekends) that is expected." : ""}
          </div>
          <div>
            Showing the last {n} of {data.bars} candles.
            {data.droppedForming ? " The candle still forming was left out, so every candle shown is complete." : ""}
          </div>
          <p className="text-neutral-600">
            Price movement and indicator lines only. This is not a signal. Moving averages and RSI are calculated by VANTAGE
            from the candles above. Candle data by Twelve Data.
          </p>
        </div>
      </div>
    );
  }

  const box = "rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200";

  return (
    <Panel title="Chart">
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="text-xs text-neutral-400">
          Pair
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className={"mt-1 block " + box}>
            {PAIRS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-neutral-400">
          Timeframe
          <select value={tf} onChange={(e) => setTf(e.target.value)} className={"mt-1 block " + box}>
            {TFS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={load}
          disabled={loading}
          className="rounded bg-green-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50"
        >
          {loading ? "Loading..." : "LOAD CHART"}
        </button>
        <a
          href={tvHref}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto rounded bg-neutral-800 px-3 py-1.5 text-xs font-bold text-green-400 hover:bg-neutral-700"
        >
          OPEN IN TRADINGVIEW
        </a>
      </div>

      <div className="mb-3 flex flex-wrap gap-3 text-xs text-neutral-400">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={s20} onChange={(e) => setS20(e.target.checked)} />
          <span className="text-amber-400">EMA 20</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={s50} onChange={(e) => setS50(e.target.checked)} />
          <span className="text-sky-400">EMA 50</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={s200} onChange={(e) => setS200(e.target.checked)} />
          <span className="text-violet-400">EMA 200</span>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={sRsi} onChange={(e) => setSRsi(e.target.checked)} />
          <span className="text-neutral-300">RSI 14</span>
        </label>
      </div>

      {error ? (
        <div className="flex items-center gap-2 text-sm text-neutral-400">
          <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
          <span>Chart unavailable: {error}</span>
        </div>
      ) : null}

      {body ?? (!error ? <p className="text-sm text-neutral-500">Choose a pair and timeframe, then press LOAD CHART. Each load uses 1 of your 8 free Twelve Data requests per minute.</p> : null)}
    </Panel>
  );
}

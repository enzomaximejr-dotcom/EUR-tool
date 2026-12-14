import Link from "next/link";
import Panel from "../../../components/Panel";
import NotConnected from "../../../components/NotConnected";
import CandleChart from "../../../components/CandleChart";
import { STOCK_TIMEFRAMES, getStockCandles } from "../../../lib/providers/twelvedata-stocks";
import { formatKigali, formatUsd } from "../../../lib/format";

export const dynamic = "force-dynamic";

export default async function StockPage({
  params,
  searchParams,
}: {
  params: Promise<{ symbol: string }>;
  searchParams: Promise<{ tf?: string | string[] }>;
}) {
  const { symbol: rawSymbol } = await params;
  const sp = await searchParams;
  const symbol = decodeURIComponent(rawSymbol).toUpperCase();
  const tfParam = Array.isArray(sp.tf) ? sp.tf[0] : sp.tf;
  const tf = STOCK_TIMEFRAMES.find((t) => t.key === tfParam) || STOCK_TIMEFRAMES.find((t) => t.key === "1d") || STOCK_TIMEFRAMES[0];

  const result = await getStockCandles(symbol, tf.key);

  const last = result.ok ? result.candles[result.candles.length - 1] : null;
  const ageMin = last ? Math.max(0, Math.round((Date.now() - last.time) / 60000)) : null;
  const base = "/stocks/" + encodeURIComponent(symbol);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/stocks" className="text-xs text-neutral-500 hover:text-green-400">
            Back to Stocks
          </Link>
          <h1 className="text-xl font-bold text-neutral-100">{symbol}</h1>
        </div>
        <a
          href={"https://www.tradingview.com/chart/?symbol=" + encodeURIComponent(symbol)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded bg-green-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-green-500"
        >
          OPEN IN TRADINGVIEW
        </a>
      </div>

      <Panel title="Timeframe">
        <div className="flex flex-wrap gap-1">
          {STOCK_TIMEFRAMES.map((t) => (
            <Link
              key={t.key}
              href={base + "?tf=" + t.key}
              className={
                "rounded px-2 py-1 text-xs " +
                (t.key === tf.key ? "bg-neutral-700 text-green-400" : "bg-neutral-900 text-neutral-400 hover:text-white")
              }
            >
              {t.label}
            </Link>
          ))}
          <span
            title="Twelve Data does not offer 3-minute candles"
            className="cursor-not-allowed rounded bg-neutral-950 px-2 py-1 text-xs text-neutral-700"
          >
            3m
          </span>
        </div>
        <p className="mt-2 text-xs text-neutral-600">
          Each chart request uses one credit of the free plan allowance (8 per minute, 800 per day, shared with the
          rest of VANTAGE).
        </p>
      </Panel>

      <Panel title="Chart">
        {result.ok ? (
          <div>
            <CandleChart candles={result.candles} intraday={tf.intraday} />
            <p className="mt-2 text-xs text-neutral-600">
              Closed candles only. Green and red show whether each candle closed above or below its open. This is price
              movement, not a signal.
            </p>
          </div>
        ) : result.reason === "not_configured" ? (
          <NotConnected what="Chart" />
        ) : (
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
            <span>Chart unavailable: {result.message}</span>
          </div>
        )}
      </Panel>

      {result.ok && last ? (
        <Panel title="Data status">
          <div className="space-y-1 text-sm text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
              <span>Source: {result.source}</span>
            </div>
            <div>Fetched: {formatKigali(result.fetchedAt)} (Africa/Kigali)</div>
            <div>
              Latest closed candle: {formatKigali(new Date(last.time).toISOString())}
              {ageMin !== null ? " (" + ageMin + " min ago)" : ""}, close {formatUsd(last.close)}
            </div>
            {result.droppedForming ? (
              <div className="text-xs text-neutral-500">The current candle is still forming, so it is not shown.</div>
            ) : null}
            <p className="text-xs text-neutral-600">
              Outside market hours the latest candle can be hours or days old. Candle times are shown in Africa/Kigali.
              The free plan is meant for evaluation and is not licensed for commercial use. Data by Twelve Data.
            </p>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

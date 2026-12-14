import Link from "next/link";
import Panel from "../../../components/Panel";
import NotConnected from "../../../components/NotConnected";
import CandleChart from "../../../components/CandleChart";
import { getOhlc } from "../../../lib/providers/coingecko";
import { formatKigali, formatUsd } from "../../../lib/format";

export const dynamic = "force-dynamic";

const RANGES = [
  { key: "30m", label: "30m (1 day)", days: "1", granularity: "30-minute", intraday: true },
  { key: "4h-7", label: "4H (7 days)", days: "7", granularity: "4-hour", intraday: true },
  { key: "4h-30", label: "4H (30 days)", days: "30", granularity: "4-hour", intraday: true },
  { key: "4d-90", label: "4-day (90 days)", days: "90", granularity: "4-day", intraday: false },
  { key: "4d-365", label: "4-day (1 year)", days: "365", granularity: "4-day", intraday: false },
];

const UNAVAILABLE = ["1m", "3m", "5m", "15m", "1H", "2H", "D", "W", "M"];

export default async function CoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ coin: string }>;
  searchParams: Promise<{ range?: string | string[]; sym?: string | string[] }>;
}) {
  const { coin } = await params;
  const sp = await searchParams;
  const rangeParam = Array.isArray(sp.range) ? sp.range[0] : sp.range;
  const symParam = Array.isArray(sp.sym) ? sp.sym[0] : sp.sym;
  const sym = symParam && /^[a-zA-Z0-9]{1,15}$/.test(symParam) ? symParam.toUpperCase() : null;
  const range = RANGES.find((r) => r.key === rangeParam) || RANGES[1];

  const result = await getOhlc(coin, range.days);

  const symQuery = sym ? "&sym=" + sym : "";
  const base = "/crypto/" + encodeURIComponent(coin);
  const tvHref = sym
    ? "https://www.tradingview.com/chart/?symbol=CRYPTO%3A" + sym + "USD"
    : "https://www.tradingview.com/chart/";

  const last = result.ok ? result.candles[result.candles.length - 1] : null;
  const ageMin = last ? Math.max(0, Math.round((Date.now() - last.time) / 60000)) : null;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/crypto" className="text-xs text-neutral-500 hover:text-green-400">
            Back to Crypto
          </Link>
          <h1 className="text-xl font-bold text-neutral-100">
            {coin}
            {sym ? " (" + sym + ")" : ""} / USD
          </h1>
        </div>
        <a
          href={tvHref}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded bg-green-600 px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-green-500"
        >
          OPEN IN TRADINGVIEW
        </a>
      </div>

      <Panel title="Timeframe">
        <div className="flex flex-wrap gap-1">
          {RANGES.map((r) => (
            <Link
              key={r.key}
              href={base + "?range=" + r.key + symQuery}
              className={
                "rounded px-2 py-1 text-xs " +
                (r.key === range.key ? "bg-neutral-700 text-green-400" : "bg-neutral-900 text-neutral-400 hover:text-white")
              }
            >
              {r.label}
            </Link>
          ))}
          {UNAVAILABLE.map((t) => (
            <span
              key={t}
              title="Not available with the current data plan"
              className="cursor-not-allowed rounded bg-neutral-950 px-2 py-1 text-xs text-neutral-700"
            >
              {t}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-600">
          Greyed timeframes are not offered by the current free data plan. CoinGecko sets candle size automatically
          from the range (30-minute, 4-hour or 4-day), and free history is limited. Other timeframes need another
          provider or a paid plan.
        </p>
      </Panel>

      <Panel title="Chart">
        {result.ok ? (
          <div>
            <CandleChart candles={result.candles} intraday={range.intraday} />
            <p className="mt-2 text-xs text-neutral-600">
              {range.granularity} candles. Green and red show whether each candle closed above or below its open. This
              is price movement, not a signal.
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
              <span className={"h-2 w-2 rounded-full " + (ageMin !== null && ageMin > 240 ? "bg-amber-500" : "bg-green-500")} aria-hidden="true" />
              <span>Source: {result.source}</span>
            </div>
            <div>Fetched: {formatKigali(result.fetchedAt)} (Africa/Kigali)</div>
            <div>
              Latest candle close: {formatKigali(new Date(last.time).toISOString())}
              {ageMin !== null ? " (" + ageMin + " min ago)" : ""}, closing price {formatUsd(last.close)}
            </div>
            <p className="text-xs text-neutral-600">
              Aggregated market data, updated by the provider about every 15 minutes. Not a live tick stream. Free
              history is limited to the past year. Data by CoinGecko.
            </p>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}

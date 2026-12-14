import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import EquityChart from "../../components/EquityChart";
import { runBacktest } from "../../lib/backtest/engine";
import { parseBacktestParams, STRATEGIES, type SearchParams } from "../../lib/backtest/params";
import { BACKTEST_TIMEFRAMES, getHistory } from "../../lib/providers/twelvedata-history";
import { formatKigali, formatPercent, formatUsd, formatUtc } from "../../lib/format";

export const dynamic = "force-dynamic";

const inputCls = "w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200";
const labelCls = "block text-xs text-neutral-400";

function Field({ label, name, value, type }: { label: string; name: string; value: string; type?: string }) {
  return (
    <label className={labelCls}>
      {label}
      <input name={name} defaultValue={value} type={type || "text"} className={inputCls + " mt-1"} />
    </label>
  );
}

function ratio(v: number | null): string {
  if (v === null) return "n/a";
  return v.toFixed(2);
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded border border-neutral-800 p-2" title={hint}>
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="mt-1 text-sm text-neutral-200">{value}</div>
    </div>
  );
}

export default async function BacktestingPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const parsed = parseBacktestParams(sp, new Date());
  const v = parsed.values;

  let history: Awaited<ReturnType<typeof getHistory>> | null = null;
  let result: ReturnType<typeof runBacktest> | null = null;
  if (parsed.run && parsed.error === null) {
    history = await getHistory(parsed.symbol, parsed.tf, parsed.start, parsed.end);
    if (history.ok) result = runBacktest(history.bars, parsed.config);
  }
  const tf = BACKTEST_TIMEFRAMES.find((t) => t.key === v.tf);
  const withTime = tf ? tf.intraday : false;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Backtesting</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Replays a simple strategy on historical candles from Twelve Data. Results describe the past only and do not
          predict future performance. Educational, not financial advice.
        </p>
      </div>

      <Panel title="Set up a test">
        <form method="get" className="space-y-3">
          <input type="hidden" name="run" value="1" />
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Symbol (US stock or ETF, e.g. AAPL)" name="symbol" value={v.symbol} />
            <label className={labelCls}>
              Timeframe
              <select name="tf" defaultValue={v.tf} className={inputCls + " mt-1"}>
                {BACKTEST_TIMEFRAMES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Start date" name="start" value={v.start} type="date" />
            <Field label="End date" name="end" value={v.end} type="date" />
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className={labelCls}>
              Strategy
              <select name="strategy" defaultValue={v.strategy} className={inputCls + " mt-1"}>
                {STRATEGIES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Starting capital (USD)" name="capital" value={v.capital} />
            <Field label="Cost per side (bps)" name="costBps" value={v.costBps} />
            <Field label="Stop-loss (%, 0 = none)" name="stopPct" value={v.stopPct} />
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <fieldset className="rounded border border-neutral-800 p-2">
              <legend className="px-1 text-xs text-neutral-400">Moving average crossover</legend>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Fast average" name="fast" value={v.fast} />
                <Field label="Slow average" name="slow" value={v.slow} />
              </div>
              <p className="mt-2 text-xs text-neutral-600">Buy when the fast average crosses above the slow one. Sell on the reverse.</p>
            </fieldset>
            <fieldset className="rounded border border-neutral-800 p-2">
              <legend className="px-1 text-xs text-neutral-400">RSI mean reversion</legend>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Period" name="rsiPeriod" value={v.rsiPeriod} />
                <Field label="Oversold" name="oversold" value={v.oversold} />
                <Field label="Exit at" name="exitLevel" value={v.exitLevel} />
              </div>
              <p className="mt-2 text-xs text-neutral-600">Buy when RSI falls to the oversold level. Sell when it recovers to the exit level.</p>
            </fieldset>
            <fieldset className="rounded border border-neutral-800 p-2">
              <legend className="px-1 text-xs text-neutral-400">Donchian breakout</legend>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Breakout lookback" name="entryLen" value={v.entryLen} />
                <Field label="Exit lookback" name="exitLen" value={v.exitLen} />
              </div>
              <p className="mt-2 text-xs text-neutral-600">Buy on a close above the recent high. Sell on a close below the recent low.</p>
            </fieldset>
          </div>

          <button type="submit" className="rounded bg-green-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-green-500">
            Run backtest
          </button>
          <p className="text-xs text-neutral-600">
            Each run uses one Twelve Data credit (free plan: 8 per minute, 800 per day, shared with the rest of
            VANTAGE). Only the settings for the chosen strategy are used.
          </p>
        </form>
      </Panel>

      {parsed.run && parsed.error !== null ? (
        <Panel title="Check your settings">
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>{parsed.error}</span>
          </div>
        </Panel>
      ) : null}

      {history && !history.ok ? (
        <Panel title="Data status">
          {history.reason === "not_configured" ? (
            <div className="space-y-2 text-sm text-neutral-400">
              <NotConnected what="Historical data" />
              <p className="text-xs text-neutral-500">Add a secret named TWELVEDATA_API_KEY to your Cloudflare Worker, then redeploy.</p>
            </div>
          ) : (
            <div className="space-y-1 text-sm text-neutral-400">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
                <span>Data unavailable: {history.message}</span>
              </div>
              <p className="text-xs text-neutral-600">No test is run on missing or invented data.</p>
            </div>
          )}
        </Panel>
      ) : null}

      {history && history.ok && result && !result.ok ? (
        <Panel title="Backtest">
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
            <span>{result.message}</span>
          </div>
        </Panel>
      ) : null}

      {history && history.ok && result && result.ok ? (
        <>
          <Panel title="Results (historical)">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label="Number of trades" value={String(result.metrics.trades)} />
              <Stat label="Win rate" value={result.metrics.winRate === null ? "n/a" : result.metrics.winRate.toFixed(1) + "%"} />
              <Stat label="Average win" value={formatPercent(result.metrics.avgWinPct)} />
              <Stat label="Average loss" value={formatPercent(result.metrics.avgLossPct)} />
              <Stat label="Risk-to-reward (avg win / avg loss)" value={ratio(result.metrics.riskReward)} />
              <Stat label="Profit factor" value={ratio(result.metrics.profitFactor)} hint="Gross profit divided by gross loss" />
              <Stat label="Maximum drawdown" value={"-" + result.metrics.maxDrawdownPct.toFixed(1) + "%"} />
              <Stat label="Strategy return" value={formatPercent(result.metrics.totalReturnPct)} />
              <Stat label="Buy and hold return" value={formatPercent(result.metrics.buyHoldPct)} />
              <Stat label="Final equity" value={formatUsd(result.metrics.finalEquity)} />
              <Stat label="Time in market" value={result.metrics.exposurePct.toFixed(0) + "%"} />
              <Stat label="Average bars held" value={result.metrics.avgBarsHeld === null ? "n/a" : result.metrics.avgBarsHeld.toFixed(1)} />
            </div>
            {result.notes.length > 0 ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-amber-500">
                {result.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </Panel>

          <Panel title="Equity curve">
            <EquityChart times={result.times} equity={result.equity} buyHold={result.buyHold} withTime={withTime} />
            <p className="mt-2 text-xs text-neutral-600">Green: strategy. Grey: buy and hold from the first bar.</p>
          </Panel>

          <Panel title={"Trades" + (result.trades.length > 100 ? " (latest 100 of " + result.trades.length + ")" : "")}>
            {result.trades.length === 0 ? (
              <p className="text-sm text-neutral-500">No trades.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="text-xs uppercase text-neutral-500">
                    <tr>
                      <th className="py-2 pr-3">Entry (UTC)</th>
                      <th className="py-2 pr-3">Exit (UTC)</th>
                      <th className="py-2 pr-3 text-right">Entry price</th>
                      <th className="py-2 pr-3 text-right">Exit price</th>
                      <th className="py-2 pr-3 text-right">Return</th>
                      <th className="py-2 pr-3 text-right">P and L</th>
                      <th className="py-2 pr-3 text-right">Bars</th>
                      <th className="py-2">Exit reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.trades.slice(-100).map((t) => (
                      <tr key={t.entryTime} className="border-t border-neutral-800">
                        <td className="py-2 pr-3 text-neutral-300">{formatUtc(t.entryTime, withTime)}</td>
                        <td className="py-2 pr-3 text-neutral-300">{formatUtc(t.exitTime, withTime)}</td>
                        <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(t.entryPrice)}</td>
                        <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(t.exitPrice)}</td>
                        <td className={"py-2 pr-3 text-right " + (t.returnPct >= 0 ? "text-green-400" : "text-red-400")}>
                          {formatPercent(t.returnPct)}
                        </td>
                        <td className={"py-2 pr-3 text-right " + (t.pnl >= 0 ? "text-green-400" : "text-red-400")}>{formatUsd(t.pnl)}</td>
                        <td className="py-2 pr-3 text-right text-neutral-400">{t.bars}</td>
                        <td className="py-2 text-xs text-neutral-500">
                          {t.exitReason === "signal" ? "Signal" : t.exitReason === "stop" ? "Stop-loss" : "End of data"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Data status and assumptions">
            <div className="space-y-1 text-sm text-neutral-400">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
                <span>Source: {history.source}</span>
              </div>
              <div>Fetched: {formatKigali(history.fetchedAt)} (Africa/Kigali)</div>
              <div>
                Data used: {result.times.length} bars from {formatUtc(result.times[0], withTime)} to{" "}
                {formatUtc(result.times[result.times.length - 1], withTime)} (UTC)
              </div>
              {history.hitLimit ? (
                <div className="text-amber-500">
                  The provider limit of 5000 bars was reached, so the tested period may be shorter than the range you
                  asked for. Check the dates above.
                </div>
              ) : null}
              {history.droppedForming ? <div className="text-xs text-neutral-500">The current bar is still forming, so it is not used.</div> : null}
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-neutral-600">
                <li>Long only, one position at a time, fully invested, compounding.</li>
                <li>Signals use the bar close. Trades fill at the next bar's open, so the test does not use future information.</li>
                <li>Costs are charged on both entry and exit. Real fills, spreads, dividends, taxes and borrowing are not modelled.</li>
                <li>A stop-loss fills at the stop, or at the open if the bar gaps below it.</li>
                <li>Prices are as returned by Twelve Data. Settings tuned on this same history can look better than they will in future (overfitting).</li>
                <li>The free plan is meant for evaluation and is not licensed for commercial use. Data by Twelve Data.</li>
              </ul>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

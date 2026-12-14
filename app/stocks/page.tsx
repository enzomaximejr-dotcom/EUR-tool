import Link from "next/link";
import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import { DEFAULT_STOCKS, getStockQuotes } from "../../lib/providers/twelvedata-stocks";
import { formatCount, formatKigali, formatPercent, formatUsd } from "../../lib/format";

export const dynamic = "force-dynamic";

export default async function StocksPage() {
  const result = await getStockQuotes(DEFAULT_STOCKS.map((s) => s.symbol));
  const sectorOf = (sym: string) => {
    const hit = DEFAULT_STOCKS.find((s) => s.symbol === sym);
    return hit ? hit.sector : "";
  };

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Stocks</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          A starter list of large US companies across sectors. The free data plan covers US equities and ETFs only, so
          European and Asian stocks need a paid plan.
        </p>
      </div>

      <Panel title="Data status">
        {result.ok ? (
          <div className="space-y-1 text-sm text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
              <span>Connected: {result.source}</span>
            </div>
            <div>Fetched: {formatKigali(result.fetchedAt)} (Africa/Kigali)</div>
            {result.failed.length > 0 ? (
              <div className="text-amber-500">
                Not loaded: {result.failed.map((f) => f.symbol + " (" + f.message + ")").join("; ")}
              </div>
            ) : null}
            <p className="text-xs text-neutral-600">
              Quotes refresh at most every 5 minutes to protect the free plan limits. Each row shows the provider's
              own quote time and whether the market is open. The free plan is meant for evaluation and is not licensed
              for commercial use. Data by Twelve Data.
            </p>
          </div>
        ) : result.reason === "not_configured" ? (
          <div className="space-y-2 text-sm text-neutral-400">
            <NotConnected what="Stock quotes" />
            <p className="text-xs text-neutral-500">
              Add a secret named TWELVEDATA_API_KEY to your Cloudflare Worker, then redeploy.
            </p>
          </div>
        ) : (
          <div className="space-y-1 text-sm text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
              <span>Data unavailable: {result.message}</span>
            </div>
            <p className="text-xs text-neutral-600">No data is shown rather than showing old or invented prices.</p>
          </div>
        )}
      </Panel>

      {result.ok ? (
        <Panel title="Market overview">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">Stock</th>
                  <th className="py-2 pr-3">Sector</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  <th className="py-2 pr-3 text-right">Change</th>
                  <th className="py-2 pr-3 text-right">Day high</th>
                  <th className="py-2 pr-3 text-right">Day low</th>
                  <th className="py-2 pr-3 text-right">Volume</th>
                  <th className="py-2 pr-3">Market</th>
                  <th className="py-2 text-right">Quote time (Kigali)</th>
                </tr>
              </thead>
              <tbody>
                {result.quotes.map((q) => {
                  const tone =
                    q.changePercent === null
                      ? "text-neutral-400"
                      : q.changePercent >= 0
                        ? "text-green-400"
                        : "text-red-400";
                  return (
                    <tr key={q.symbol} className="border-t border-neutral-800">
                      <td className="py-2 pr-3">
                        <Link href={"/stocks/" + encodeURIComponent(q.symbol)} className="text-neutral-200 hover:text-green-400">
                          {q.symbol}
                        </Link>{" "}
                        <span className="text-xs text-neutral-500">{q.name || ""}</span>
                      </td>
                      <td className="py-2 pr-3 text-xs text-neutral-500">{sectorOf(q.symbol)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-200">{formatUsd(q.price)}</td>
                      <td className={"py-2 pr-3 text-right " + tone}>{formatPercent(q.changePercent)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(q.high)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(q.low)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatCount(q.volume)}</td>
                      <td className="py-2 pr-3 text-xs text-neutral-500">
                        {q.marketOpen === null ? "n/a" : q.marketOpen ? "Open" : "Closed"}
                      </td>
                      <td className="py-2 text-right text-xs text-neutral-500">{formatKigali(q.quotedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <Panel title="Signals">
        <p className="text-sm text-neutral-500">
          Colours show price movement since the previous close, not a signal. Signals come from the analysis engine on
          the Signal Analysis page.
        </p>
      </Panel>
    </div>
  );
}

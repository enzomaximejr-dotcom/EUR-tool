import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import { getMajorForex } from "../../lib/providers/twelvedata";
import { formatKigali, formatPercent } from "../../lib/format";

export const dynamic = "force-dynamic";

function formatRate(value: number | null, symbol: string): string {
  if (value === null) return "n/a";
  return value.toFixed(symbol.includes("JPY") ? 3 : 5);
}

export default async function ForexPage() {
  const result = await getMajorForex();

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Forex</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Major currency pairs with the latest price, daily change and daily range.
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
            <p className="text-xs text-neutral-600">
              Snapshot data, not a live tick stream. Refreshed at most every 5 minutes. Data by Twelve Data.
            </p>
          </div>
        ) : result.reason === "not_configured" ? (
          <div className="space-y-2 text-sm text-neutral-400">
            <NotConnected what="Forex prices" />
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
        <Panel title="Major pairs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">Pair</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  <th className="py-2 pr-3 text-right">Change</th>
                  <th className="py-2 pr-3 text-right">Day high</th>
                  <th className="py-2 pr-3 text-right">Day low</th>
                  <th className="py-2 pr-3 text-right">Market</th>
                  <th className="py-2 text-right">Updated (Kigali)</th>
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
                      <td className="py-2 pr-3 text-neutral-200">{q.symbol}</td>
                      <td className="py-2 pr-3 text-right text-neutral-200">{formatRate(q.price, q.symbol)}</td>
                      <td className={"py-2 pr-3 text-right " + tone}>{formatPercent(q.changePercent)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatRate(q.high, q.symbol)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatRate(q.low, q.symbol)}</td>
                      <td className="py-2 pr-3 text-right text-xs text-neutral-500">
                        {q.marketOpen === null ? "n/a" : q.marketOpen ? "Open" : "Closed"}
                      </td>
                      <td className="py-2 text-right text-xs text-neutral-500">{formatKigali(q.updatedAt)}</td>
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
          Signals appear after the indicator and scoring engine is built (Phase 3). Colours above show daily price
          movement only, not a signal.
        </p>
      </Panel>
    </div>
  );
}

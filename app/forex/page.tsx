import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import { getMajorForex } from "../../lib/providers/twelvedata";
import { formatKigali, formatPercent } from "../../lib/format";
import PriceChart from "../../components/PriceChart";

export const dynamic = "force-dynamic";

function px(v: number | null, symbol: string): string {
  if (v === null) return "n/a";
  return v.toFixed(symbol.includes("JPY") ? 3 : 5);
}

export default async function ForexPage() {
  const result = await getMajorForex();

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Forex</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">Major currency pairs with daily change and range.</p>
      </div>

      <Panel title="Data status">
        {result.ok ? (
          <div className="space-y-1 text-sm text-neutral-400">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500" aria-hidden="true" />
              <span>Connected: {result.source}</span>
            </div>
            <div>Fetched: {formatKigali(result.fetchedAt)} (Africa/Kigali)</div>
            <p className="text-xs text-neutral-600">Snapshot quotes, not a live tick stream. Prices can be delayed depending on your plan.</p>
          </div>
        ) : result.reason === "not_configured" ? (
          <div className="space-y-2 text-sm text-neutral-400">
            <NotConnected what="Forex prices" />
            <p className="text-xs text-neutral-500">Add a secret named TWELVEDATA_API_KEY to your Cloudflare Worker, then redeploy.</p>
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
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">Pair</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  <th className="py-2 pr-3 text-right">Change</th>
                  <th className="py-2 pr-3 text-right">High</th>
                  <th className="py-2 pr-3 text-right">Low</th>
                  <th className="py-2 text-right">Day bar start (Kigali)</th>
                </tr>
              </thead>
              <tbody>
                {result.quotes.map((q) => {
                  const tone = q.changePct === null ? "text-neutral-400" : q.changePct >= 0 ? "text-green-400" : "text-red-400";
                  return (
                    <tr key={q.symbol} className="border-t border-neutral-800">
                      <td className="py-2 pr-3 text-neutral-200">{q.symbol}</td>
                      <td className="py-2 pr-3 text-right text-neutral-200">{px(q.price, q.symbol)}</td>
                      <td className={"py-2 pr-3 text-right " + tone}>{formatPercent(q.changePct)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{px(q.high, q.symbol)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{px(q.low, q.symbol)}</td>
                      <td className="py-2 text-right text-xs text-neutral-500">{formatKigali(q.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      <PriceChart />
    </div>
  );
}

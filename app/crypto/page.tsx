import Link from "next/link";
import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import { getTopCrypto } from "../../lib/providers/coingecko";
import { formatCompactUsd, formatKigali, formatPercent, formatUsd } from "../../lib/format";

export const dynamic = "force-dynamic";

export default async function CryptoPage() {
  const result = await getTopCrypto(25);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Crypto</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Top cryptocurrencies by market capitalisation, with 24-hour change, range, volume and market cap.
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
              Snapshot data, not a live tick stream. Prices can lag exchange prices. Data by CoinGecko.
            </p>
          </div>
        ) : result.reason === "not_configured" ? (
          <div className="space-y-2 text-sm text-neutral-400">
            <NotConnected what="Crypto prices" />
            <p className="text-xs text-neutral-500">
              Add a secret named COINGECKO_API_KEY to your Cloudflare Worker (a free CoinGecko Demo key works), then
              redeploy.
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
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">Asset</th>
                  <th className="py-2 pr-3 text-right">Price</th>
                  <th className="py-2 pr-3 text-right">24h</th>
                  <th className="py-2 pr-3 text-right">24h high</th>
                  <th className="py-2 pr-3 text-right">24h low</th>
                  <th className="py-2 pr-3 text-right">Volume</th>
                  <th className="py-2 pr-3 text-right">Market cap</th>
                  <th className="py-2 text-right">Updated (Kigali)</th>
                </tr>
              </thead>
              <tbody>
                {result.assets.map((a) => {
                  const tone =
                    a.change24h === null ? "text-neutral-400" : a.change24h >= 0 ? "text-green-400" : "text-red-400";
                  return (
                    <tr key={a.id} className="border-t border-neutral-800">
                      <td className="py-2 pr-3">
                        <Link href={"/crypto/" + a.id + "?sym=" + encodeURIComponent(a.symbol)} className="text-neutral-200 hover:text-green-400">
                          {a.name}
                        </Link>{" "}
                        <span className="text-xs uppercase text-neutral-500">{a.symbol}</span>
                      </td>
                      <td className="py-2 pr-3 text-right text-neutral-200">{formatUsd(a.price)}</td>
                      <td className={"py-2 pr-3 text-right " + tone}>{formatPercent(a.change24h)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(a.high24h)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatUsd(a.low24h)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatCompactUsd(a.volume24h)}</td>
                      <td className="py-2 pr-3 text-right text-neutral-400">{formatCompactUsd(a.marketCap)}</td>
                      <td className="py-2 text-right text-xs text-neutral-500">{formatKigali(a.updatedAt)}</td>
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
          Signals appear after the indicator and scoring engine is built (Phase 3). Colours above show 24-hour price
          movement only, not a signal.
        </p>
      </Panel>
    </div>
  );
}

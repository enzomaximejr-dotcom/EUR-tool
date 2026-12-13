import Link from "next/link";
import Panel from "../components/Panel";
import NotConnected from "../components/NotConnected";
import DashboardClient from "../components/DashboardClient";
import { getTopCrypto } from "../lib/providers/coingecko";
import { getEconomicCalendar } from "../lib/providers/financecalendar";
import { formatKigali, formatPercent, formatUsd } from "../lib/format";

export const dynamic = "force-dynamic";

const TOOLS = [
  { href: "/analysis", title: "Signal Analysis", text: "Full evidence behind one signal" },
  { href: "/market-opportunities", title: "Market Opportunities", text: "Signals grouped by the five levels" },
  { href: "/trend-scanner", title: "Trend Scanner", text: "Clearest trends across your symbols" },
  { href: "/ai-analyst", title: "AI Analyst", text: "Ask questions about a market" },
  { href: "/economic-calendar", title: "Economic Calendar", text: "High-impact releases and countdowns" },
  { href: "/forex", title: "Forex", text: "Major pairs overview" },
];

export default async function Page() {
  const [crypto, cal] = await Promise.all([getTopCrypto(25), getEconomicCalendar()]);
  const now = Date.now();
  const upcoming = cal.ok ? cal.events.filter((e) => e.time !== null && e.time > now).slice(0, 5) : [];

  return (
    <div className="flex flex-col gap-3 p-3">
      <DashboardClient />

      <div className="grid gap-3 md:grid-cols-2">
        <Panel title="Crypto: top by market cap">
          {crypto.ok ? (
            <>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-neutral-500">
                  <tr><th className="py-1 pr-3">Asset</th><th className="py-1 pr-3 text-right">Price</th><th className="py-1 text-right">24h</th></tr>
                </thead>
                <tbody>
                  {crypto.assets.slice(0, 8).map((a) => (
                    <tr key={a.id} className="border-t border-neutral-800">
                      <td className="py-1 pr-3 text-neutral-200">{a.name} <span className="text-xs uppercase text-neutral-500">{a.symbol}</span></td>
                      <td className="py-1 pr-3 text-right text-neutral-300">{formatUsd(a.price)}</td>
                      <td className={"py-1 text-right " + (a.change24h === null ? "text-neutral-400" : a.change24h >= 0 ? "text-green-400" : "text-red-400")}>{formatPercent(a.change24h)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-neutral-600">
                {crypto.source}, fetched {formatKigali(crypto.fetchedAt)} (Kigali). Snapshot, not live ticks. <Link href="/crypto" className="underline hover:text-green-400">Full table</Link>
              </p>
            </>
          ) : crypto.reason === "not_configured" ? (
            <NotConnected what="Crypto prices" />
          ) : (
            <p className="text-sm text-neutral-400">Crypto data unavailable: {crypto.message}</p>
          )}
        </Panel>

        <Panel title="Upcoming high-impact events">
          {cal.ok ? (
            upcoming.length > 0 ? (
              <>
                <ul className="space-y-2 text-sm">
                  {upcoming.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-2 first:border-0 first:pt-0">
                      <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">HIGH</span>
                      <span className="text-neutral-200">{e.currency ? e.currency + " " : ""}{e.event}</span>
                      <span className="text-xs text-neutral-500">{formatKigali(new Date(e.time as number).toISOString())} (Kigali)</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-neutral-600">Source: {cal.source}. <Link href="/economic-calendar" className="underline hover:text-green-400">Full calendar</Link></p>
              </>
            ) : (
              <p className="text-sm text-neutral-500">No upcoming high-impact events in the loaded window.</p>
            )
          ) : cal.reason === "not_configured" ? (
            <NotConnected what="Economic calendar" />
          ) : (
            <p className="text-sm text-neutral-400">Calendar unavailable: {cal.message}</p>
          )}
        </Panel>
      </div>

      <Panel title="Tools">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((t) => (
            <Link key={t.href} href={t.href} className="rounded border border-neutral-800 p-3 transition-colors hover:border-green-600">
              <div className="text-sm font-semibold text-neutral-200">{t.title}</div>
              <div className="text-xs text-neutral-500">{t.text}</div>
            </Link>
          ))}
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-3">
        <Panel title="Latest news"><p className="text-sm text-neutral-500">Not built yet. It needs an authorised news provider.</p></Panel>
        <Panel title="Market sentiment"><p className="text-sm text-neutral-500">Not built yet. It needs a verifiable sentiment source.</p></Panel>
        <Panel title="Recent alerts"><p className="text-sm text-neutral-500">Alerts need accounts, which are not built yet.</p></Panel>
      </div>
    </div>
  );
}

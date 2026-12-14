"use client";

import { useCallback, useEffect, useState } from "react";

type Quote =
  | { symbol: string; ok: false; message: string }
  | {
      symbol: string;
      ok: true;
      price: number;
      change: number | null;
      percentChange: number | null;
      previousClose: number | null;
      high: number | null;
      low: number | null;
      timestamp: number | null;
      marketOpen: boolean | null;
    };

type Payload = { source: string; fetchedAt: string; quotes: Quote[] };

type Item = { symbol: string; name: string; unit: string; drivers: string };
type Group = { title: string; items: Item[] };

// Keep symbols in sync with the whitelist in app/api/commodities/route.ts.
const GROUPS: Group[] = [
  {
    title: "Precious metals",
    items: [
      {
        symbol: "XAU/USD",
        name: "Gold",
        unit: "USD per troy oz",
        drivers: "US real yields, the dollar, central-bank buying and demand for safe havens.",
      },
      {
        symbol: "XAG/USD",
        name: "Silver",
        unit: "USD per troy oz",
        drivers: "Follows gold, plus industrial demand (electronics, solar). Usually moves more than gold.",
      },
      {
        symbol: "XPT/USD",
        name: "Platinum",
        unit: "USD per troy oz",
        drivers: "Auto catalysts, industrial use and supply from South Africa.",
      },
      {
        symbol: "XPD/USD",
        name: "Palladium",
        unit: "USD per troy oz",
        drivers: "Mostly petrol-car catalysts; supply is concentrated in Russia and South Africa.",
      },
    ],
  },
  {
    title: "Energy",
    items: [
      {
        symbol: "WTI/USD",
        name: "WTI crude oil",
        unit: "USD per barrel",
        drivers: "OPEC+ output decisions, US inventories, global demand and geopolitical supply risk.",
      },
      {
        symbol: "XBR/USD",
        name: "Brent crude oil",
        unit: "USD per barrel",
        drivers: "Same drivers as WTI; Brent is the international benchmark and trades at a spread to WTI.",
      },
      {
        symbol: "NG/USD",
        name: "Natural gas",
        unit: "USD per MMBtu",
        drivers: "Weather, storage reports and LNG export demand. Very volatile.",
      },
    ],
  },
];

const REFRESH_MS = 60_000;

function fmtPrice(n: number) {
  const d = Math.abs(n) >= 100 ? 2 : 3;
  return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtSigned(n: number, d = 2) {
  return (n > 0 ? "+" : "") + n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtTime(ms: number) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

export default function CommoditiesPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/commodities");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Request failed.");
      setData(json as Payload);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  const bySymbol = new Map<string, Quote>((data?.quotes ?? []).map((q) => [q.symbol, q]));

  return (
    <div className="cm">
      <style>{css}</style>

      <header className="cm-head">
        <h1>Commodities</h1>
        <p>
          Metals and energy prices, with the main forces that move each one. For setups to trade them, see the{" "}
          <a href="/strategy-library">Strategy Library</a>; check scheduled releases in the{" "}
          <a href="/economic-calendar">Economic Calendar</a>.
        </p>
      </header>

      <div className="cm-status" role="status" aria-live="polite">
        {loading && <span>Loading prices...</span>}
        {!loading && data && (
          <span>
            Source: {data.source}. Fetched {fmtTime(Date.parse(data.fetchedAt))} (Africa/Kigali). Refreshes every minute.
          </span>
        )}
        {error && (
          <span className="cm-error">
            {error}{" "}
            <button type="button" className="cm-btn" onClick={load}>
              Try again
            </button>
          </span>
        )}
      </div>

      {GROUPS.map((g) => (
        <section key={g.title} className="cm-group" aria-labelledby={`g-${g.title}`}>
          <h2 id={`g-${g.title}`}>{g.title}</h2>
          <ul className="cm-list">
            {g.items.map((it) => {
              const q = bySymbol.get(it.symbol);
              return (
                <li key={it.symbol} className="cm-row">
                  <div className="cm-id">
                    <strong>{it.name}</strong>
                    <span className="cm-sub">
                      {it.symbol} · {it.unit}
                    </span>
                  </div>

                  <div className="cm-quote">
                    {!q ? (
                      <span className="cm-sub">{loading ? "Loading..." : "No data"}</span>
                    ) : !q.ok ? (
                      <span className="cm-sub" title={q.message}>
                        Not available from the data provider
                      </span>
                    ) : (
                      <>
                        <span className="cm-price">{fmtPrice(q.price)}</span>
                        {q.change !== null && q.percentChange !== null && (
                          <span className={q.change >= 0 ? "cm-pos" : "cm-neg"}>
                            {fmtSigned(q.change, 2)} ({fmtSigned(q.percentChange, 2)}%)
                          </span>
                        )}
                        <span className="cm-sub">
                          {q.low !== null && q.high !== null ? `Day range ${fmtPrice(q.low)} to ${fmtPrice(q.high)}. ` : ""}
                          {q.timestamp ? `Quote ${fmtTime(q.timestamp * 1000)}.` : ""}
                          {q.marketOpen === false ? " Market closed." : ""}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="cm-drivers">
                    <span className="cm-label">What moves it</span>
                    {it.drivers}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="cm-foot">
        Prices come from a third-party data provider and may be delayed or differ from your broker. Educational
        analysis only. Not personalised financial advice. Technical signals are not predictions.
      </p>
    </div>
  );
}

const css = `
.cm{--line:color-mix(in srgb,currentColor 16%,transparent);--soft:color-mix(in srgb,currentColor 6%,transparent);--mute:color-mix(in srgb,currentColor 68%,transparent);--accent:#2f9e8f;--pos:#2f9e5f;--neg:#d6584f;max-width:980px;margin:0 auto;padding:24px 16px 48px;line-height:1.5}
.cm a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
.cm-head h1{font-size:1.75rem;margin:0 0 6px;font-weight:650;letter-spacing:-.01em}
.cm-head p{margin:0;color:var(--mute);max-width:68ch}
.cm-status{margin:18px 0 0;font-size:.85rem;color:var(--mute);min-height:1.4em}
.cm-error{color:var(--neg)}
.cm-btn{font:inherit;font-size:.8rem;padding:3px 10px;border-radius:6px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer;margin-left:6px}
.cm-btn:hover{background:var(--soft)}
.cm-btn:focus-visible,.cm a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cm-group{margin-top:28px}
.cm-group h2{font-size:1.1rem;margin:0 0 8px;font-weight:600}
.cm-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.cm-row{display:grid;grid-template-columns:minmax(150px,1fr) minmax(220px,1.4fr) minmax(200px,1.4fr);gap:8px 20px;padding:16px 4px;border-bottom:1px solid var(--line);align-items:start}
.cm-id,.cm-quote{display:grid;gap:2px}
.cm-id strong{font-size:1.02rem;font-weight:600}
.cm-sub{font-size:.8rem;color:var(--mute)}
.cm-price{font-size:1.35rem;font-weight:600;font-variant-numeric:tabular-nums}
.cm-quote .cm-pos,.cm-quote .cm-neg{font-size:.9rem;font-weight:600;font-variant-numeric:tabular-nums}
.cm-pos{color:var(--pos)}
.cm-neg{color:var(--neg)}
.cm-drivers{margin:0;font-size:.88rem;color:var(--mute)}
.cm-label{display:block;font-size:.75rem;margin-bottom:2px}
.cm-foot{margin-top:28px;font-size:.8rem;color:var(--mute)}
@media (max-width:760px){.cm-row{grid-template-columns:1fr}}
`;

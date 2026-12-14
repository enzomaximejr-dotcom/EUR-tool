"use client";

import { useEffect, useMemo, useState } from "react";

type Side = "Buy" | "Sell";

type Trade = {
  id: string;
  date: string;
  symbol: string;
  market: string;
  side: Side;
  entry: number;
  stop: number;
  exit: number | null;
  risk: number | null; // amount risked in account currency (optional)
  strategy: string;
  notes: string;
};

const STORAGE_KEY = "vantage-journal-v1";
const MARKETS = ["Forex", "Crypto", "Stocks", "Indices", "Commodities"];
const STRATEGIES = [
  "Moving average crossover",
  "Trend pullback to moving average",
  "Multi-timeframe trend alignment",
  "Consolidation breakout",
  "Donchian channel breakout",
  "Opening range breakout",
  "RSI mean reversion",
  "Bollinger band reversion",
  "Bollinger squeeze",
  "MACD momentum",
  "RSI / MACD divergence",
  "Support and resistance bounce",
  "Fibonacci retracement pullback",
  "Range trading",
  "Post-news pullback",
  "Other",
];

function rMultiple(t: Trade): number | null {
  if (t.exit === null) return null;
  const risk = Math.abs(t.entry - t.stop);
  if (risk === 0) return null;
  const dir = t.side === "Buy" ? 1 : -1;
  return (dir * (t.exit - t.entry)) / risk;
}

function fmt(n: number, d = 2) {
  return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function signed(n: number, d = 2) {
  return (n > 0 ? "+" : "") + fmt(n, d);
}

function todayKigali() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Kigali" });
}

function csvCell(v: string | number | null) {
  const s = v === null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const emptyForm = {
  date: "",
  symbol: "",
  market: "Forex",
  side: "Buy" as Side,
  entry: "",
  stop: "",
  exit: "",
  risk: "",
  strategy: STRATEGIES[0],
  notes: "",
};

export default function TradingJournalPage() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState<Record<string, string>>({});
  const [storageNote, setStorageNote] = useState("");

  useEffect(() => {
    setForm((f) => ({ ...f, date: todayKigali() }));
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setTrades(JSON.parse(raw) as Trade[]);
    } catch {
      setStorageNote("Saved trades could not be read in this browser.");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trades));
    } catch {
      setStorageNote("Trades could not be saved in this browser. Export a CSV to keep a copy.");
    }
  }, [trades, loaded]);

  const set = (k: keyof typeof emptyForm, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function addTrade(e: React.FormEvent) {
    e.preventDefault();
    const entry = parseFloat(form.entry);
    const stop = parseFloat(form.stop);
    const exit = form.exit.trim() === "" ? null : parseFloat(form.exit);
    const risk = form.risk.trim() === "" ? null : parseFloat(form.risk);

    if (!form.symbol.trim()) return setError("Enter a symbol, for example EURUSD.");
    if (Number.isNaN(entry) || Number.isNaN(stop)) return setError("Entry and stop must be numbers.");
    if (exit !== null && Number.isNaN(exit)) return setError("Exit must be a number, or leave it empty for an open trade.");
    if (risk !== null && (Number.isNaN(risk) || risk < 0)) return setError("Amount risked must be zero or more.");
    if (form.side === "Buy" && stop >= entry) return setError("For a buy, the stop must be below the entry.");
    if (form.side === "Sell" && stop <= entry) return setError("For a sell, the stop must be above the entry.");

    const trade: Trade = {
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()),
      date: form.date || todayKigali(),
      symbol: form.symbol.trim().toUpperCase(),
      market: form.market,
      side: form.side,
      entry,
      stop,
      exit,
      risk,
      strategy: form.strategy,
      notes: form.notes.trim(),
    };
    setTrades((t) => [trade, ...t]);
    setError("");
    setForm((f) => ({ ...emptyForm, date: f.date, market: f.market, strategy: f.strategy }));
  }

  function closeTrade(id: string) {
    const v = parseFloat(closing[id] ?? "");
    if (Number.isNaN(v)) return;
    setTrades((t) => t.map((x) => (x.id === id ? { ...x, exit: v } : x)));
    setClosing((c) => {
      const n = { ...c };
      delete n[id];
      return n;
    });
  }

  function removeTrade(id: string) {
    setTrades((t) => t.filter((x) => x.id !== id));
  }

  function exportCsv() {
    const header = ["date", "symbol", "market", "side", "entry", "stop", "exit", "risk_amount", "r_multiple", "strategy", "notes"];
    const rows = trades.map((t) => {
      const r = rMultiple(t);
      return [t.date, t.symbol, t.market, t.side, t.entry, t.stop, t.exit, t.risk, r === null ? "" : r.toFixed(2), t.strategy, t.notes]
        .map(csvCell)
        .join(",");
    });
    const blob = new Blob([[header.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vantage-journal-${todayKigali()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const stats = useMemo(() => {
    const closed = trades.filter((t) => t.exit !== null).slice().reverse(); // oldest first
    const rs = closed.map((t) => rMultiple(t)).filter((r): r is number => r !== null);
    const wins = rs.filter((r) => r > 0);
    const losses = rs.filter((r) => r <= 0);
    const totalR = rs.reduce((a, b) => a + b, 0);
    const sumWin = wins.reduce((a, b) => a + b, 0);
    const sumLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    let run = 0;
    const curve = rs.map((r) => (run += r));
    const money = closed.reduce((a, t) => {
      const r = rMultiple(t);
      return r !== null && t.risk !== null ? a + r * t.risk : a;
    }, 0);
    const hasMoney = closed.some((t) => t.risk !== null && rMultiple(t) !== null);
    return {
      closedCount: rs.length,
      openCount: trades.length - closed.length,
      winRate: rs.length ? (wins.length / rs.length) * 100 : null,
      avgR: rs.length ? totalR / rs.length : null,
      totalR,
      avgWin: wins.length ? sumWin / wins.length : null,
      avgLoss: losses.length ? -sumLoss / losses.length : null,
      profitFactor: sumLoss > 0 ? sumWin / sumLoss : null,
      best: rs.length ? Math.max(...rs) : null,
      worst: rs.length ? Math.min(...rs) : null,
      curve,
      money,
      hasMoney,
    };
  }, [trades]);

  return (
    <div className="tj">
      <style>{css}</style>

      <header className="tj-head">
        <h1>Trading Journal</h1>
        <p>
          Log each trade with its entry, stop and exit. Results are measured in R, where 1R is the amount you
          risked, so trades of different sizes can be compared.
        </p>
      </header>

      <section aria-labelledby="stats-h" className="tj-block">
        <h2 id="stats-h">Performance</h2>
        {stats.closedCount === 0 ? (
          <p className="tj-empty">Close your first trade to see win rate, average R and the equity curve.</p>
        ) : (
          <>
            <dl className="tj-stats">
              <Stat label="Closed trades" value={String(stats.closedCount)} />
              <Stat label="Win rate" value={stats.winRate === null ? "-" : `${fmt(stats.winRate, 0)}%`} />
              <Stat label="Average R" value={stats.avgR === null ? "-" : signed(stats.avgR)} />
              <Stat label="Total R" value={signed(stats.totalR)} />
              <Stat label="Average win" value={stats.avgWin === null ? "-" : signed(stats.avgWin)} />
              <Stat label="Average loss" value={stats.avgLoss === null ? "-" : signed(stats.avgLoss)} />
              <Stat label="Profit factor" value={stats.profitFactor === null ? "-" : fmt(stats.profitFactor)} />
              <Stat
                label="Best / worst"
                value={stats.best === null || stats.worst === null ? "-" : `${signed(stats.best)} / ${signed(stats.worst)}`}
              />
              {stats.hasMoney && <Stat label="Result (from risk amounts)" value={signed(stats.money)} />}
              <Stat label="Open trades" value={String(stats.openCount)} />
            </dl>
            <Curve points={stats.curve} />
            {stats.closedCount < 30 && (
              <p className="tj-note">
                With fewer than 30 closed trades, these figures can change a lot from one trade to the next.
              </p>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="add-h" className="tj-block">
        <h2 id="add-h">Log a trade</h2>
        <form onSubmit={addTrade} className="tj-form" noValidate>
          <label>
            Date
            <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} />
          </label>
          <label>
            Symbol
            <input value={form.symbol} onChange={(e) => set("symbol", e.target.value)} placeholder="EURUSD" />
          </label>
          <label>
            Market
            <select value={form.market} onChange={(e) => set("market", e.target.value)}>
              {MARKETS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select value={form.side} onChange={(e) => set("side", e.target.value)}>
              <option>Buy</option>
              <option>Sell</option>
            </select>
          </label>
          <label>
            Entry price
            <input inputMode="decimal" value={form.entry} onChange={(e) => set("entry", e.target.value)} />
          </label>
          <label>
            Stop price
            <input inputMode="decimal" value={form.stop} onChange={(e) => set("stop", e.target.value)} />
          </label>
          <label>
            Exit price
            <input
              inputMode="decimal"
              value={form.exit}
              onChange={(e) => set("exit", e.target.value)}
              placeholder="Empty if still open"
            />
          </label>
          <label>
            Amount risked (optional)
            <input inputMode="decimal" value={form.risk} onChange={(e) => set("risk", e.target.value)} placeholder="e.g. 50" />
          </label>
          <label className="tj-wide">
            Strategy
            <select value={form.strategy} onChange={(e) => set("strategy", e.target.value)}>
              {STRATEGIES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="tj-full">
            Notes
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Why you took it, what you saw, what you would change"
            />
          </label>
          <div className="tj-full tj-actions">
            <button type="submit" className="tj-btn tj-primary">
              Save trade
            </button>
            {error && (
              <span role="alert" className="tj-error">
                {error}
              </span>
            )}
          </div>
        </form>
      </section>

      <section aria-labelledby="log-h" className="tj-block">
        <div className="tj-logbar">
          <h2 id="log-h">Trade log</h2>
          <button type="button" className="tj-btn" onClick={exportCsv} disabled={trades.length === 0}>
            Export CSV
          </button>
        </div>
        {storageNote && (
          <p role="status" className="tj-error">
            {storageNote}
          </p>
        )}
        {trades.length === 0 ? (
          <p className="tj-empty">No trades yet. Log one above and it will appear here.</p>
        ) : (
          <div className="tj-scroll">
            <table className="tj-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th>Entry</th>
                  <th>Stop</th>
                  <th>Exit</th>
                  <th>R</th>
                  <th>Strategy</th>
                  <th>
                    <span className="tj-sr">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => {
                  const r = rMultiple(t);
                  return (
                    <tr key={t.id}>
                      <td>{t.date}</td>
                      <td>
                        <strong>{t.symbol}</strong>
                        <div className="tj-sub">{t.market}</div>
                      </td>
                      <td>{t.side}</td>
                      <td>{t.entry}</td>
                      <td>{t.stop}</td>
                      <td>
                        {t.exit !== null ? (
                          t.exit
                        ) : (
                          <span className="tj-close">
                            <input
                              aria-label={`Exit price for ${t.symbol}`}
                              inputMode="decimal"
                              placeholder="Exit"
                              value={closing[t.id] ?? ""}
                              onChange={(e) => setClosing((c) => ({ ...c, [t.id]: e.target.value }))}
                            />
                            <button type="button" className="tj-btn" onClick={() => closeTrade(t.id)}>
                              Close
                            </button>
                          </span>
                        )}
                      </td>
                      <td className={r === null ? "" : r > 0 ? "tj-pos" : "tj-neg"}>{r === null ? "Open" : signed(r)}</td>
                      <td>
                        {t.strategy}
                        {t.notes && <div className="tj-sub">{t.notes}</div>}
                      </td>
                      <td>
                        <button type="button" className="tj-btn tj-ghost" onClick={() => removeTrade(t.id)} aria-label={`Delete ${t.symbol} trade from ${t.date}`}>
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="tj-foot">
        Trades are stored in this browser only. Clearing site data removes them, so export a CSV now and then.
        Educational tool only. Not personalised financial advice.
      </p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="tj-stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Curve({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const w = 600;
  const h = 140;
  const pad = 8;
  const all = [0, ...points];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / (all.length - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - ((v - min) / span) * (h - pad * 2);
  const d = all.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <figure className="tj-curve">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Equity curve in R, ending at ${signed(last)}R after ${points.length} trades`}>
        <line x1={pad} x2={w - pad} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="4 4" />
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <figcaption>Cumulative R, oldest trade to newest</figcaption>
    </figure>
  );
}

const css = `
.tj{--line:color-mix(in srgb,currentColor 16%,transparent);--soft:color-mix(in srgb,currentColor 6%,transparent);--mute:color-mix(in srgb,currentColor 68%,transparent);--accent:#2f9e8f;--pos:#2f9e5f;--neg:#d6584f;max-width:1040px;margin:0 auto;padding:24px 16px 48px;line-height:1.5}
.tj-head h1{font-size:1.75rem;margin:0 0 6px;font-weight:650;letter-spacing:-.01em}
.tj-head p{margin:0;color:var(--mute);max-width:68ch}
.tj-block{margin-top:30px}
.tj-block h2{font-size:1.1rem;margin:0 0 12px;font-weight:600}
.tj-empty,.tj-note{color:var(--mute);font-size:.9rem;margin:0}
.tj-note{margin-top:10px}
.tj-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;margin:0;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--line)}
.tj-stat{padding:12px 14px;background:Canvas;background-image:linear-gradient(var(--soft),var(--soft))}
.tj-stat dt{font-size:.8rem;color:var(--mute)}
.tj-stat dd{margin:2px 0 0;font-size:1.15rem;font-weight:600;font-variant-numeric:tabular-nums}
.tj-curve{margin:16px 0 0}
.tj-curve svg{width:100%;height:auto;max-height:180px;color:inherit}
.tj-curve figcaption{font-size:.8rem;color:var(--mute)}
.tj-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.tj-form label{display:grid;gap:4px;font-size:.85rem;color:var(--mute)}
.tj-form input,.tj-form select,.tj-form textarea,.tj-close input{font:inherit;color:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:transparent;min-width:0}
.tj-form select option{color:#111;background:#fff}
.tj-wide{grid-column:span 2}
.tj-full{grid-column:1/-1}
.tj-actions{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.tj-btn{font:inherit;font-size:.875rem;padding:7px 14px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
.tj-btn:hover:not(:disabled){background:var(--soft)}
.tj-btn:disabled{opacity:.5;cursor:not-allowed}
.tj-primary{background:var(--accent);border-color:var(--accent);color:#fff}
.tj-primary:hover:not(:disabled){background:var(--accent);filter:brightness(1.08)}
.tj-ghost{border-color:transparent;color:var(--mute)}
.tj-error{color:var(--neg);font-size:.875rem;margin:0}
.tj input:focus-visible,.tj select:focus-visible,.tj textarea:focus-visible,.tj-btn:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tj-logbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}
.tj-logbar h2{margin:0}
.tj-scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px}
.tj-table{width:100%;border-collapse:collapse;font-size:.9rem;font-variant-numeric:tabular-nums}
.tj-table th{text-align:left;font-weight:500;color:var(--mute);font-size:.8rem;padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
.tj-table td{padding:10px 12px;border-bottom:1px solid var(--line);vertical-align:top}
.tj-table tr:last-child td{border-bottom:0}
.tj-sub{font-size:.8rem;color:var(--mute);max-width:36ch}
.tj-pos{color:var(--pos);font-weight:600}
.tj-neg{color:var(--neg);font-weight:600}
.tj-close{display:flex;gap:6px}
.tj-close input{width:84px;padding:5px 8px}
.tj-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.tj-foot{margin-top:28px;font-size:.8rem;color:var(--mute)}
@media (max-width:560px){.tj-wide{grid-column:1/-1}}
`;

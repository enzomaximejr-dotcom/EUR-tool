"use client";

import { useEffect, useState } from "react";

type Settings = {
  timezone: string;
  clock: "24h" | "12h";
  market: string;
  timeframe: string;
  currency: string;
  balance: string; // optional, kept as text so the field can be edited freely
  riskPercent: string;
  rewardRisk: string;
};

const SETTINGS_KEY = "vantage-settings-v1";
const JOURNAL_KEY = "vantage-journal-v1";

const DEFAULTS: Settings = {
  timezone: "Africa/Kigali",
  clock: "24h",
  market: "Forex",
  timeframe: "1H",
  currency: "USD",
  balance: "",
  riskPercent: "1",
  rewardRisk: "2",
};

const TIMEZONES = [
  "Africa/Kigali",
  "Africa/Nairobi",
  "Africa/Lagos",
  "Africa/Johannesburg",
  "UTC",
  "Europe/London",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "America/New_York",
  "America/Chicago",
];
const MARKETS = ["Forex", "Crypto", "Stocks", "Indices", "Commodities"];
const TIMEFRAMES = ["1m", "3m", "5m", "15m", "30m", "1H", "2H", "4H", "D", "W", "M"];
const CURRENCIES = ["USD", "EUR", "GBP", "RWF", "KES", "NGN", "ZAR"];

function journalCount(): number {
  try {
    const raw = localStorage.getItem(JOURNAL_KEY);
    return raw ? (JSON.parse(raw) as unknown[]).length : 0;
  } catch {
    return 0;
  }
}

export default function SettingsPage() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [tradeCount, setTradeCount] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) setS({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) });
    } catch {
      setMessage("Saved settings could not be read in this browser. Defaults are shown.");
    }
    setTradeCount(journalCount());
    setNow(Date.now());
    setLoaded(true);
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
      setSaved(true);
      const t = setTimeout(() => setSaved(false), 1800);
      return () => clearTimeout(t);
    } catch {
      setMessage("Settings could not be saved in this browser.");
    }
  }, [s, loaded]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const risk = parseFloat(s.riskPercent);
  const rr = parseFloat(s.rewardRisk);
  const bal = parseFloat(s.balance);
  const riskInvalid = s.riskPercent.trim() === "" || Number.isNaN(risk) || risk <= 0 || risk > 10;
  const rrInvalid = s.rewardRisk.trim() === "" || Number.isNaN(rr) || rr <= 0;
  const balInvalid = s.balance.trim() !== "" && (Number.isNaN(bal) || bal < 0);
  const riskAmount = !riskInvalid && !balInvalid && s.balance.trim() !== "" ? (bal * risk) / 100 : null;

  const preview =
    now === null
      ? ""
      : new Intl.DateTimeFormat("en-GB", {
          timeZone: s.timezone,
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: s.clock === "12h",
        }).format(new Date(now));

  function clearJournal() {
    try {
      localStorage.removeItem(JOURNAL_KEY);
      setTradeCount(0);
      setMessage("Journal cleared.");
    } catch {
      setMessage("The journal could not be cleared in this browser.");
    }
    setConfirmClear(false);
  }

  function resetSettings() {
    setS(DEFAULTS);
    setMessage("Settings reset to defaults.");
  }

  return (
    <div className="st">
      <style>{css}</style>

      <header className="st-head">
        <h1>Settings</h1>
        <p>
          Your display and trading defaults. They save automatically in this browser.
          <span className={"st-saved" + (saved ? " is-on" : "")} role="status" aria-live="polite">
            {saved ? "Saved" : ""}
          </span>
        </p>
      </header>

      <section className="st-block" aria-labelledby="disp-h">
        <h2 id="disp-h">Display</h2>
        <div className="st-grid">
          <label>
            Timezone
            <select value={s.timezone} onChange={(e) => set("timezone", e.target.value)}>
              {TIMEZONES.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <label>
            Clock
            <select value={s.clock} onChange={(e) => set("clock", e.target.value as Settings["clock"])}>
              <option value="24h">24-hour</option>
              <option value="12h">12-hour</option>
            </select>
          </label>
        </div>
        <p className="st-hint">
          Time now in {s.timezone}: <strong>{preview || "..."}</strong>
        </p>
      </section>

      <section className="st-block" aria-labelledby="trade-h">
        <h2 id="trade-h">Trading defaults</h2>
        <div className="st-grid">
          <label>
            Default market
            <select value={s.market} onChange={(e) => set("market", e.target.value)}>
              {MARKETS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label>
            Default timeframe
            <select value={s.timeframe} onChange={(e) => set("timeframe", e.target.value)}>
              {TIMEFRAMES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Account currency
            <select value={s.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Account size (optional)
            <input
              inputMode="decimal"
              value={s.balance}
              onChange={(e) => set("balance", e.target.value)}
              aria-invalid={balInvalid}
              placeholder="e.g. 5000"
            />
            {balInvalid && <span className="st-err">Enter a number, or leave empty.</span>}
          </label>
          <label>
            Risk per trade (%)
            <input
              inputMode="decimal"
              value={s.riskPercent}
              onChange={(e) => set("riskPercent", e.target.value)}
              aria-invalid={riskInvalid}
            />
            {riskInvalid && <span className="st-err">Enter a value above 0 and up to 10.</span>}
          </label>
          <label>
            Target reward to risk
            <input
              inputMode="decimal"
              value={s.rewardRisk}
              onChange={(e) => set("rewardRisk", e.target.value)}
              aria-invalid={rrInvalid}
            />
            {rrInvalid && <span className="st-err">Enter a number above 0.</span>}
          </label>
        </div>
        {!riskInvalid && risk > 2 && (
          <p className="st-hint st-warn">
            {risk}% per trade is high. A short losing streak at that size cuts deeply into an account, and many
            traders keep single-trade risk to 1 to 2 percent.
          </p>
        )}
        {riskAmount !== null && (
          <p className="st-hint">
            At these settings you risk about{" "}
            <strong>
              {riskAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })} {s.currency}
            </strong>{" "}
            per trade and aim for {rrInvalid ? "..." : (riskAmount * rr).toLocaleString("en-US", { maximumFractionDigits: 2 })}{" "}
            {s.currency} on a winner.
          </p>
        )}
      </section>

      <section className="st-block" aria-labelledby="data-h">
        <h2 id="data-h">Your data</h2>
        <p className="st-hint">
          Settings and the Trading Journal are stored in this browser only. They do not sync to other devices and
          are removed if you clear site data.
        </p>

        <div className="st-data">
          <div>
            <strong>Trading journal</strong>
            <div className="st-sub">
              {tradeCount} {tradeCount === 1 ? "trade" : "trades"} saved
            </div>
          </div>
          {!confirmClear ? (
            <button type="button" className="st-btn" disabled={tradeCount === 0} onClick={() => setConfirmClear(true)}>
              Clear journal
            </button>
          ) : (
            <span className="st-confirm">
              Delete {tradeCount} {tradeCount === 1 ? "trade" : "trades"}? This cannot be undone. Export a CSV from the{" "}
              <a href="/trading-journal">Trading Journal</a> first if you want a copy.
              <button type="button" className="st-btn st-danger" onClick={clearJournal}>
                Delete trades
              </button>
              <button type="button" className="st-btn" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </span>
          )}
        </div>

        <div className="st-data">
          <div>
            <strong>Settings</strong>
            <div className="st-sub">Return everything on this page to its defaults.</div>
          </div>
          <button type="button" className="st-btn" onClick={resetSettings}>
            Reset settings
          </button>
        </div>

        {message && (
          <p role="status" className="st-hint">
            {message}
          </p>
        )}
      </section>

      <p className="st-foot">
        Educational analysis only. Not personalised financial advice. Technical signals are not predictions.
      </p>
    </div>
  );
}

const css = `
.st{--line:color-mix(in srgb,currentColor 16%,transparent);--soft:color-mix(in srgb,currentColor 6%,transparent);--mute:color-mix(in srgb,currentColor 68%,transparent);--accent:#2f9e8f;--neg:#d6584f;--warn:#c98a12;max-width:760px;margin:0 auto;padding:24px 16px 48px;line-height:1.5}
.st a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
.st-head h1{font-size:1.75rem;margin:0 0 6px;font-weight:650;letter-spacing:-.01em}
.st-head p{margin:0;color:var(--mute);max-width:64ch}
.st-saved{margin-left:10px;font-size:.85rem;color:var(--accent);opacity:0;transition:opacity .2s}
.st-saved.is-on{opacity:1}
.st-block{margin-top:30px;padding-top:20px;border-top:1px solid var(--line)}
.st-block h2{font-size:1.1rem;margin:0 0 12px;font-weight:600}
.st-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}
.st-grid label{display:grid;gap:4px;font-size:.85rem;color:var(--mute);align-content:start}
.st select,.st input{font:inherit;color:inherit;padding:8px 10px;border-radius:8px;border:1px solid var(--line);background:transparent;min-width:0}
.st select option{color:#111;background:#fff}
.st input[aria-invalid="true"]{border-color:var(--neg)}
.st select:focus-visible,.st input:focus-visible,.st-btn:focus-visible,.st a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.st-err{color:var(--neg);font-size:.8rem}
.st-hint{margin:12px 0 0;font-size:.9rem;color:var(--mute);max-width:64ch}
.st-warn{color:var(--warn)}
.st-hint strong{color:inherit;font-variant-numeric:tabular-nums}
.st-data{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding:14px 0;border-bottom:1px solid var(--line)}
.st-sub{font-size:.85rem;color:var(--mute)}
.st-confirm{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:.88rem;max-width:520px}
.st-btn{font:inherit;font-size:.875rem;padding:7px 14px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
.st-btn:hover:not(:disabled){background:var(--soft)}
.st-btn:disabled{opacity:.5;cursor:not-allowed}
.st-danger{background:var(--neg);border-color:var(--neg);color:#fff}
.st-danger:hover:not(:disabled){background:var(--neg);filter:brightness(1.08)}
.st-foot{margin-top:28px;font-size:.8rem;color:var(--mute)}
`;

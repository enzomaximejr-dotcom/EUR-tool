"use client";

import { useMemo, useState } from "react";

type Category = "Trend" | "Breakout" | "Mean reversion" | "Momentum" | "Price action";
type Level = "Beginner" | "Intermediate" | "Advanced";

type Strategy = {
  id: string;
  name: string;
  category: Category;
  level: Level;
  markets: string[];
  timeframes: string;
  summary: string;
  indicators: string[];
  entry: string[];
  exit: string[];
  worksWhen: string;
  failsWhen: string;
};

const STRATEGIES: Strategy[] = [
  {
    id: "ma-crossover",
    name: "Moving average crossover",
    category: "Trend",
    level: "Beginner",
    markets: ["Forex", "Crypto", "Indices", "Commodities"],
    timeframes: "4H, Daily",
    summary:
      "Follows the trend by acting when a faster moving average crosses a slower one.",
    indicators: ["EMA 20 / EMA 50", "EMA 50 / EMA 200", "ATR 14"],
    entry: [
      "Buy when the fast EMA closes above the slow EMA and price is above both.",
      "Sell when the fast EMA closes below the slow EMA and price is below both.",
      "Wait for the candle to close; intrabar crosses often reverse.",
    ],
    exit: [
      "Exit on the opposite cross, or trail a stop 2 x ATR behind price.",
      "Place the initial stop beyond the most recent swing low (buy) or high (sell).",
    ],
    worksWhen: "Markets are trending cleanly with pullbacks that stay shallow.",
    failsWhen:
      "Price chops sideways. Crosses repeat, and each one loses a little (whipsaw).",
  },
  {
    id: "ma-pullback",
    name: "Trend pullback to moving average",
    category: "Trend",
    level: "Beginner",
    markets: ["Forex", "Stocks", "Indices", "Crypto"],
    timeframes: "1H, 4H",
    summary:
      "Joins an established trend by entering when price pulls back to a rising or falling average.",
    indicators: ["EMA 20", "EMA 50", "RSI 14"],
    entry: [
      "Confirm the trend: EMA 20 above EMA 50 and both sloping up (reverse for sells).",
      "Wait for price to touch or dip into the EMA 20-50 zone.",
      "Enter on a bullish reversal candle that closes back above the EMA 20.",
    ],
    exit: [
      "Stop below the pullback low.",
      "Target the previous swing high, then trail the remainder.",
    ],
    worksWhen: "A strong trend exists and pullbacks are orderly.",
    failsWhen: "The pullback is really a trend reversal, which shows as a close beyond the EMA 50 on rising volume.",
  },
  {
    id: "mtf-alignment",
    name: "Multi-timeframe trend alignment",
    category: "Trend",
    level: "Intermediate",
    markets: ["Forex", "Crypto", "Indices", "Stocks"],
    timeframes: "Daily + 4H + 1H",
    summary:
      "Only trades in the direction the higher timeframes agree on, and times entries on the lower one.",
    indicators: ["EMA 50 on each timeframe", "MACD", "Market structure"],
    entry: [
      "Daily and 4H trend point the same way (higher highs and higher lows, or the reverse).",
      "On the 1H chart, wait for a pullback and a break of the short-term counter-trend line.",
      "Skip the trade if the daily trend and 4H trend disagree.",
    ],
    exit: [
      "Stop beyond the 1H swing that triggered the entry.",
      "Scale out at the 4H swing high or low; trail the rest on the 4H.",
    ],
    worksWhen: "Higher timeframes are aligned and a clear lower-timeframe pullback appears.",
    failsWhen: "Timeframes flip direction often, usually around major news or at the end of a long trend.",
  },
  {
    id: "range-breakout",
    name: "Consolidation breakout",
    category: "Breakout",
    level: "Intermediate",
    markets: ["Forex", "Crypto", "Stocks", "Indices"],
    timeframes: "1H, 4H, Daily",
    summary:
      "Trades the move that starts when price leaves a tight range after a period of low volatility.",
    indicators: ["Support and resistance", "Volume", "ATR 14", "Bollinger Band width"],
    entry: [
      "Identify a range with at least two touches on both edges.",
      "Enter when a candle closes beyond the edge by more than 0.25 x ATR.",
      "Prefer breakouts with above-average volume.",
    ],
    exit: [
      "Stop back inside the range, around the midpoint.",
      "Initial target: the range height projected from the breakout level.",
    ],
    worksWhen: "Volatility has been compressing and a catalyst or session open arrives.",
    failsWhen: "The breakout has no volume and price falls back into the range (false breakout).",
  },
  {
    id: "donchian",
    name: "Donchian channel breakout",
    category: "Breakout",
    level: "Intermediate",
    markets: ["Commodities", "Forex", "Indices", "Crypto"],
    timeframes: "Daily, Weekly",
    summary:
      "A classic rules-based trend system: buy new highs, sell new lows, cut losers quickly.",
    indicators: ["Donchian channel 20 / 55", "ATR 20"],
    entry: [
      "Buy when price closes above the highest high of the last 20 (or 55) bars.",
      "Sell when price closes below the lowest low of the same window.",
    ],
    exit: [
      "Exit buys on a close below the 10-bar low (sells: above the 10-bar high).",
      "Stop at 2 x ATR from entry; size the position so that stop equals a fixed percent of the account.",
    ],
    worksWhen: "Large, sustained trends appear. A few big winners pay for many small losses.",
    failsWhen: "Markets range for long periods. Win rate is typically low, so it needs patience.",
  },
  {
    id: "orb",
    name: "Opening range breakout",
    category: "Breakout",
    level: "Intermediate",
    markets: ["Stocks", "Indices"],
    timeframes: "5M, 15M",
    summary:
      "Uses the high and low of the first 15 to 30 minutes of the session as the trigger levels.",
    indicators: ["Opening range high / low", "VWAP", "Volume"],
    entry: [
      "Mark the high and low of the first 15 or 30 minutes after the open.",
      "Buy on a close above the range high with price above VWAP; sell on the mirror case.",
    ],
    exit: [
      "Stop at the opposite side of the range, or at the midpoint for a tighter risk.",
      "Take profit at 1.5 to 2 x the range size, or at the close.",
    ],
    worksWhen: "There is a gap or news driving the open and volume is high.",
    failsWhen: "The range is very wide already, or the day is quiet and choppy.",
  },
  {
    id: "rsi-reversion",
    name: "RSI mean reversion",
    category: "Mean reversion",
    level: "Beginner",
    markets: ["Forex", "Stocks", "Indices"],
    timeframes: "1H, 4H, Daily",
    summary:
      "Looks for stretched moves that tend to snap back toward average in range-bound markets.",
    indicators: ["RSI 14 (or RSI 2)", "EMA 200 as trend filter"],
    entry: [
      "Buy when RSI falls below 30 and then closes back above 30, with price above the EMA 200.",
      "Sell when RSI rises above 70 and closes back below 70, with price below the EMA 200.",
      "Use the trend filter so you are not fading a strong trend.",
    ],
    exit: [
      "Take profit near the 20-period moving average or when RSI reaches 50.",
      "Stop beyond the extreme of the stretch.",
    ],
    worksWhen: "Price is ranging or in a mild trend and pullbacks are short.",
    failsWhen: "A strong trend keeps RSI pinned above 70 or below 30 and price keeps going.",
  },
  {
    id: "bb-reversion",
    name: "Bollinger band reversion",
    category: "Mean reversion",
    level: "Intermediate",
    markets: ["Forex", "Indices", "Stocks"],
    timeframes: "15M, 1H",
    summary:
      "Fades closes outside the bands when the market is not trending.",
    indicators: ["Bollinger Bands (20, 2)", "ADX 14", "RSI 14"],
    entry: [
      "Only trade when ADX is below 20 to 25 (no strong trend).",
      "Sell when a candle closes above the upper band and the next candle closes back inside; buy on the mirror case.",
    ],
    exit: [
      "Target the middle band (20-period average).",
      "Stop just beyond the extreme candle of the move.",
    ],
    worksWhen: "Price oscillates around a stable average.",
    failsWhen: "A breakout starts and price walks along the band. The ADX filter helps avoid this.",
  },
  {
    id: "bb-squeeze",
    name: "Bollinger squeeze",
    category: "Breakout",
    level: "Advanced",
    markets: ["Forex", "Crypto", "Indices", "Stocks"],
    timeframes: "1H, 4H",
    summary:
      "Trades the expansion that tends to follow a period of unusually low volatility.",
    indicators: ["Bollinger Band width", "Keltner Channel", "Momentum oscillator"],
    entry: [
      "Detect the squeeze: Bollinger Bands move inside the Keltner Channel, or band width sits near a 6-month low.",
      "Enter in the direction of the first strong close outside the bands, confirmed by momentum turning the same way.",
    ],
    exit: [
      "Stop on the other side of the squeeze range.",
      "Trail with the middle band; exit when price closes back through it.",
    ],
    worksWhen: "Volatility cycles from quiet to active, often around sessions or data releases.",
    failsWhen: "The first move is a fake-out. Waiting for a confirmed close reduces, but does not remove, this.",
  },
  {
    id: "macd-momentum",
    name: "MACD momentum",
    category: "Momentum",
    level: "Beginner",
    markets: ["Forex", "Stocks", "Crypto", "Indices"],
    timeframes: "1H, 4H, Daily",
    summary:
      "Uses the MACD line crossing its signal line, filtered by the larger trend, to time momentum shifts.",
    indicators: ["MACD (12, 26, 9)", "EMA 200"],
    entry: [
      "Buy when MACD crosses above its signal line below the zero line and price is above the EMA 200.",
      "Sell when MACD crosses below its signal line above the zero line and price is below the EMA 200.",
    ],
    exit: [
      "Exit on the opposite cross, or at the next significant swing level.",
      "Stop beyond the last swing point.",
    ],
    worksWhen: "A pullback inside a trend is ending and momentum resumes.",
    failsWhen: "Price is flat. MACD crosses constantly with no follow-through.",
  },
  {
    id: "divergence",
    name: "RSI / MACD divergence",
    category: "Momentum",
    level: "Advanced",
    markets: ["Forex", "Crypto", "Stocks", "Indices"],
    timeframes: "4H, Daily",
    summary:
      "Flags weakening trends when price makes a new extreme but the oscillator does not.",
    indicators: ["RSI 14 or MACD histogram", "Key support and resistance", "Candlestick patterns"],
    entry: [
      "Look for price making a higher high while RSI makes a lower high (bearish), or the reverse (bullish).",
      "Enter only after confirmation: a break of the most recent swing low (bearish) or high (bullish).",
    ],
    exit: [
      "Stop above the divergence high (bearish) or below the low (bullish).",
      "First target: the last major support or resistance level.",
    ],
    worksWhen: "A mature trend meets a strong level and momentum is fading.",
    failsWhen: "Divergence repeats while a strong trend continues. Acting without confirmation is the main error.",
  },
  {
    id: "sr-bounce",
    name: "Support and resistance bounce",
    category: "Price action",
    level: "Beginner",
    markets: ["Forex", "Stocks", "Indices", "Commodities"],
    timeframes: "1H, 4H, Daily",
    summary:
      "Trades reactions at horizontal levels that price has respected several times before.",
    indicators: ["Horizontal levels (3+ touches)", "Candlestick patterns"],
    entry: [
      "Mark levels from the Daily and 4H charts where price reversed at least three times.",
      "Enter on a rejection candle (pin bar, engulfing) at the level, in the direction of the bounce.",
    ],
    exit: [
      "Stop just beyond the level, with a small buffer for noise (about 0.5 x ATR).",
      "Target the next opposing level; require at least 1.5R reward to risk.",
    ],
    worksWhen: "Levels are clean and well tested, and the market is not in a strong breakout.",
    failsWhen: "A level breaks. Each retest weakens it, so a fourth or fifth touch is less reliable.",
  },
  {
    id: "fib-retrace",
    name: "Fibonacci retracement pullback",
    category: "Price action",
    level: "Intermediate",
    markets: ["Forex", "Crypto", "Indices", "Stocks"],
    timeframes: "1H, 4H",
    summary:
      "Looks for trend continuation entries when a pullback stalls at common retracement levels.",
    indicators: ["Fibonacci 38.2 / 50 / 61.8", "Trend structure", "Candlestick patterns"],
    entry: [
      "Draw the retracement from the swing low to the swing high of the latest impulse (reverse for downtrends).",
      "Look for a reversal signal inside the 38.2 to 61.8 zone, ideally overlapping a prior support or an EMA.",
    ],
    exit: [
      "Stop below the 78.6 level or the swing low.",
      "Target the prior high, then the 127.2 extension.",
    ],
    worksWhen: "The impulse move was strong and the pullback is on lower activity.",
    failsWhen: "Price slices through 61.8 and 78.6, which signals the trend may be over.",
  },
  {
    id: "range-trading",
    name: "Range trading",
    category: "Mean reversion",
    level: "Beginner",
    markets: ["Forex", "Commodities", "Indices"],
    timeframes: "15M, 1H",
    summary:
      "Buys near the bottom of a well-defined range and sells near the top, taking small, frequent targets.",
    indicators: ["Support and resistance", "Stochastic (14, 3, 3)", "ADX 14"],
    entry: [
      "Confirm a range: at least two touches on each edge and ADX below 20.",
      "Buy near support when Stochastic turns up from oversold; sell near resistance on the mirror case.",
    ],
    exit: [
      "Take profit at the middle or the opposite edge of the range.",
      "Stop outside the range. If price closes beyond it, the setup is invalid.",
    ],
    worksWhen: "Markets are quiet, such as the Asian session for many forex pairs.",
    failsWhen: "A breakout happens. Always keep the stop outside the range and exit the idea once it breaks.",
  },
  {
    id: "event-pullback",
    name: "Post-news pullback",
    category: "Price action",
    level: "Advanced",
    markets: ["Forex", "Indices", "Commodities"],
    timeframes: "5M, 15M",
    summary:
      "Waits for the first violent reaction to a scheduled release to settle, then trades the retracement.",
    indicators: ["Economic calendar", "EMA 20", "ATR 14"],
    entry: [
      "Check the Economic Calendar for high-impact events and stay flat before the release.",
      "After the spike, wait 15 to 30 minutes for spreads to normalize.",
      "Enter on the first pullback that holds the EMA 20 in the direction of the move.",
    ],
    exit: [
      "Stop beyond the pullback low or high.",
      "Target the spike extreme; cut the trade if price returns to the pre-news level.",
    ],
    worksWhen: "The release changes the picture and the market commits to a direction.",
    failsWhen: "Spreads stay wide, or price reverses the entire spike. Slippage can be large around news.",
  },
];

const CATEGORIES: ("All" | Category)[] = [
  "All",
  "Trend",
  "Breakout",
  "Mean reversion",
  "Momentum",
  "Price action",
];
const LEVELS: ("All levels" | Level)[] = ["All levels", "Beginner", "Intermediate", "Advanced"];

export default function StrategyLibraryPage() {
  const [category, setCategory] = useState<"All" | Category>("All");
  const [level, setLevel] = useState<"All levels" | Level>("All levels");
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STRATEGIES.filter((s) => {
      if (category !== "All" && s.category !== category) return false;
      if (level !== "All levels" && s.level !== level) return false;
      if (!q) return true;
      const haystack = [
        s.name,
        s.summary,
        s.category,
        s.markets.join(" "),
        s.indicators.join(" "),
        s.timeframes,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [category, level, query]);

  return (
    <div className="sl">
      <style>{css}</style>

      <header className="sl-head">
        <h1>Strategy Library</h1>
        <p>
          {STRATEGIES.length} documented approaches with entry rules, exits and the conditions where
          each one tends to fail. Use them to learn, then check them in{" "}
          <a href="/backtesting">Backtesting</a> before risking money.
        </p>
      </header>

      <div className="sl-controls">
        <div className="sl-chips" role="group" aria-label="Filter by category">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={"sl-chip" + (category === c ? " is-on" : "")}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="sl-row">
          <input
            type="search"
            className="sl-input"
            placeholder="Search by name, indicator or market"
            aria-label="Search strategies"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="sl-input sl-select"
            aria-label="Filter by level"
            value={level}
            onChange={(e) => setLevel(e.target.value as typeof level)}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="sl-count" aria-live="polite">
        {results.length === 0
          ? "No strategies match these filters."
          : `Showing ${results.length} of ${STRATEGIES.length}`}
      </p>

      {results.length === 0 && (
        <button
          type="button"
          className="sl-chip"
          onClick={() => {
            setCategory("All");
            setLevel("All levels");
            setQuery("");
          }}
        >
          Clear filters
        </button>
      )}

      <ul className="sl-list">
        {results.map((s) => (
          <li key={s.id}>
            <details className="sl-item">
              <summary>
                <span className="sl-title">
                  <strong>{s.name}</strong>
                  <span className="sl-sum">{s.summary}</span>
                </span>
                <span className="sl-meta">
                  <span className="sl-tag">{s.category}</span>
                  <span className="sl-tag sl-tag-soft">{s.level}</span>
                </span>
              </summary>

              <div className="sl-body">
                <dl className="sl-facts">
                  <div>
                    <dt>Markets</dt>
                    <dd>{s.markets.join(", ")}</dd>
                  </div>
                  <div>
                    <dt>Timeframes</dt>
                    <dd>{s.timeframes}</dd>
                  </div>
                  <div>
                    <dt>Indicators</dt>
                    <dd>{s.indicators.join(", ")}</dd>
                  </div>
                </dl>

                <div className="sl-cols">
                  <section>
                    <h3>Entry</h3>
                    <ul>
                      {s.entry.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3>Exit and risk</h3>
                    <ul>
                      {s.exit.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </section>
                </div>

                <div className="sl-cols">
                  <section>
                    <h3>Works when</h3>
                    <p>{s.worksWhen}</p>
                  </section>
                  <section>
                    <h3>Fails when</h3>
                    <p>{s.failsWhen}</p>
                  </section>
                </div>

                <p className="sl-links">
                  <a href="/backtesting">Test in Backtesting</a>
                  <a href="/risk-calculator">Size the trade</a>
                </p>
              </div>
            </details>
          </li>
        ))}
      </ul>

      <p className="sl-foot">
        Educational content only. Not personalised financial advice. No strategy is guaranteed to
        profit, and past results do not predict future ones.
      </p>
    </div>
  );
}

const css = `
.sl{--line:color-mix(in srgb,currentColor 16%,transparent);--soft:color-mix(in srgb,currentColor 6%,transparent);--mute:color-mix(in srgb,currentColor 68%,transparent);--accent:#2f9e8f;max-width:980px;margin:0 auto;padding:24px 16px 48px;line-height:1.5}
.sl a{color:var(--accent);text-decoration:underline;text-underline-offset:2px}
.sl-head h1{font-size:1.75rem;margin:0 0 6px;font-weight:650;letter-spacing:-.01em}
.sl-head p{margin:0;color:var(--mute);max-width:68ch}
.sl-controls{margin:22px 0 8px;display:grid;gap:12px}
.sl-chips{display:flex;flex-wrap:wrap;gap:8px}
.sl-chip{font:inherit;font-size:.875rem;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:inherit;cursor:pointer}
.sl-chip:hover{background:var(--soft)}
.sl-chip.is-on{background:var(--accent);border-color:var(--accent);color:#fff}
.sl-chip:focus-visible,.sl-input:focus-visible,.sl-item summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.sl-row{display:flex;flex-wrap:wrap;gap:8px}
.sl-input{font:inherit;padding:9px 12px;border-radius:8px;border:1px solid var(--line);background:transparent;color:inherit;min-width:0}
.sl-row .sl-input:first-child{flex:1 1 260px}
.sl-select{flex:0 0 auto}
.sl-select option{color:#111;background:#fff}
.sl-count{margin:10px 0;font-size:.875rem;color:var(--mute)}
.sl-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.sl-list>li{border-bottom:1px solid var(--line)}
.sl-item summary{list-style:none;cursor:pointer;display:flex;gap:16px;justify-content:space-between;align-items:flex-start;padding:16px 4px}
.sl-item summary::-webkit-details-marker{display:none}
.sl-item summary::after{content:"+";order:3;font-size:1.25rem;line-height:1;color:var(--mute);margin-left:4px}
.sl-item[open] summary::after{content:"\\2212"}
.sl-item summary:hover{background:var(--soft)}
.sl-title{display:grid;gap:2px;flex:1;min-width:0}
.sl-title strong{font-size:1.05rem;font-weight:600}
.sl-sum{color:var(--mute);font-size:.9rem;max-width:70ch}
.sl-meta{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;flex:0 0 auto}
.sl-tag{font-size:.75rem;padding:2px 8px;border-radius:6px;border:1px solid var(--accent);color:var(--accent);white-space:nowrap}
.sl-tag-soft{border-color:var(--line);color:var(--mute)}
.sl-body{padding:4px 4px 22px;display:grid;gap:18px}
.sl-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:0;padding:12px;border-radius:8px;background:var(--soft)}
.sl-facts dt{font-size:.8rem;color:var(--mute)}
.sl-facts dd{margin:0;font-size:.9rem}
.sl-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px}
.sl-body h3{font-size:.95rem;margin:0 0 6px;font-weight:600}
.sl-body ul{margin:0;padding-left:18px;display:grid;gap:6px;font-size:.92rem}
.sl-body p{margin:0;font-size:.92rem}
.sl-links{display:flex;gap:18px;font-size:.9rem}
.sl-foot{margin-top:28px;font-size:.8rem;color:var(--mute)}
@media (max-width:560px){.sl-item summary{flex-direction:column;gap:8px}.sl-item summary::after{display:none}.sl-meta{justify-content:flex-start}}
`;

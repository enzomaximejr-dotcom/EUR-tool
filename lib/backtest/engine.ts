import type { Candle } from "../providers/coingecko";

export type StrategyConfig =
  | { key: "sma-cross"; fast: number; slow: number }
  | { key: "rsi-reversion"; period: number; oversold: number; exitLevel: number }
  | { key: "donchian-breakout"; entryLen: number; exitLen: number };

export type BacktestConfig = {
  strategy: StrategyConfig;
  initialCapital: number;
  costBps: number; // cost per side in basis points (commission plus slippage)
  stopPct: number; // 0 means no stop
};

export type Trade = {
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  pnl: number;
  bars: number;
  exitReason: "signal" | "stop" | "end";
};

export type Metrics = {
  trades: number;
  winRate: number | null;
  avgWinPct: number | null;
  avgLossPct: number | null;
  riskReward: number | null;
  profitFactor: number | null;
  expectancyPct: number | null;
  avgBarsHeld: number | null;
  totalReturnPct: number;
  buyHoldPct: number;
  maxDrawdownPct: number;
  exposurePct: number;
  finalEquity: number;
};

export type BacktestResult =
  | {
      ok: true;
      trades: Trade[];
      metrics: Metrics;
      times: number[];
      equity: number[];
      buyHold: number[];
      notes: string[];
    }
  | { ok: false; message: string };

// ---------- indicators ----------

export function sma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

// Wilder's RSI.
export function rsi(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgG = gain / period;
  let avgL = loss / period;
  out[period] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    avgG = (avgG * (period - 1) + g) / period;
    avgL = (avgL * (period - 1) + l) / period;
    out[i] = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  return out;
}

// Highest value of the previous `period` entries, excluding the current one.
export function highestPrev(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  for (let i = period; i < values.length; i++) {
    let m = -Infinity;
    for (let j = i - period; j < i; j++) if (values[j] > m) m = values[j];
    out[i] = m;
  }
  return out;
}

export function lowestPrev(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  for (let i = period; i < values.length; i++) {
    let m = Infinity;
    for (let j = i - period; j < i; j++) if (values[j] < m) m = values[j];
    out[i] = m;
  }
  return out;
}

// ---------- signals (computed on the bar close) ----------

export function buildSignals(bars: Candle[], s: StrategyConfig): { enter: boolean[]; exit: boolean[] } {
  const n = bars.length;
  const enter: boolean[] = new Array(n).fill(false);
  const exit: boolean[] = new Array(n).fill(false);
  const closes = bars.map((b) => b.close);

  if (s.key === "sma-cross") {
    const f = sma(closes, s.fast);
    const sl = sma(closes, s.slow);
    for (let i = 1; i < n; i++) {
      const f0 = f[i - 1];
      const f1 = f[i];
      const s0 = sl[i - 1];
      const s1 = sl[i];
      if (f0 === null || f1 === null || s0 === null || s1 === null) continue;
      enter[i] = f0 <= s0 && f1 > s1;
      exit[i] = f0 >= s0 && f1 < s1;
    }
  } else if (s.key === "rsi-reversion") {
    const r = rsi(closes, s.period);
    for (let i = 0; i < n; i++) {
      const v = r[i];
      if (v === null) continue;
      enter[i] = v <= s.oversold;
      exit[i] = v >= s.exitLevel;
    }
  } else {
    const hi = highestPrev(bars.map((b) => b.high), s.entryLen);
    const lo = lowestPrev(bars.map((b) => b.low), s.exitLen);
    for (let i = 0; i < n; i++) {
      const h = hi[i];
      const l = lo[i];
      if (h !== null) enter[i] = closes[i] > h;
      if (l !== null) exit[i] = closes[i] < l;
    }
  }
  return { enter, exit };
}

function mean(xs: number[]): number | null {
  if (xs.length === 0) return null;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

// ---------- simulation ----------
// Long only, one position at a time, fully invested. A signal on a bar close is filled at the NEXT bar's
// open, so the test never uses information that was not available at the time. A stop is checked inside
// each bar using its low; if the bar opens below the stop, the fill is at the open.

export function runBacktest(bars: Candle[], cfg: BacktestConfig): BacktestResult {
  const n = bars.length;
  if (n < 30) return { ok: false, message: "Not enough data: " + n + " bars returned, at least 30 are needed." };

  const sig = buildSignals(bars, cfg.strategy);
  const cost = cfg.costBps / 10000;

  let cash = cfg.initialCapital;
  let pos: { idx: number; raw: number; eff: number; shares: number; stop: number | null } | null = null;
  let pendingEntry = false;
  let pendingExit = false;
  let barsInMarket = 0;
  const trades: Trade[] = [];
  const equity: number[] = [];

  const closePos = (i: number, rawExit: number, reason: Trade["exitReason"]) => {
    if (!pos) return;
    const eff = rawExit * (1 - cost);
    const proceeds = pos.shares * eff;
    trades.push({
      entryTime: bars[pos.idx].time,
      exitTime: bars[i].time,
      entryPrice: pos.raw,
      exitPrice: rawExit,
      returnPct: (eff / pos.eff - 1) * 100,
      pnl: proceeds - pos.shares * pos.eff,
      bars: i - pos.idx,
      exitReason: reason,
    });
    cash = proceeds;
    pos = null;
  };

  for (let i = 0; i < n; i++) {
    const b = bars[i];

    if (pendingEntry && !pos) {
      const raw = b.open;
      const eff = raw * (1 + cost);
      pos = {
        idx: i,
        raw,
        eff,
        shares: cash / eff,
        stop: cfg.stopPct > 0 ? raw * (1 - cfg.stopPct / 100) : null,
      };
      cash = 0;
    } else if (pendingExit && pos) {
      closePos(i, b.open, "signal");
    }
    pendingEntry = false;
    pendingExit = false;

    if (pos && pos.stop !== null && b.low <= pos.stop) {
      closePos(i, b.open <= pos.stop ? b.open : pos.stop, "stop");
    }

    if (pos) barsInMarket++;
    equity.push(pos ? pos.shares * b.close : cash);

    if (i < n - 1) {
      if (!pos && sig.enter[i]) pendingEntry = true;
      else if (pos && sig.exit[i]) pendingExit = true;
    }
  }

  if (pos) {
    closePos(n - 1, bars[n - 1].close, "end");
    equity[n - 1] = cash;
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const avgWin = mean(wins.map((t) => t.returnPct));
  const avgLoss = mean(losses.map((t) => t.returnPct));
  let grossWin = 0;
  let grossLoss = 0;
  for (const t of trades) {
    if (t.pnl > 0) grossWin += t.pnl;
    else if (t.pnl < 0) grossLoss -= t.pnl;
  }

  let peak = cfg.initialCapital;
  let maxDd = 0;
  for (const e of equity) {
    if (e > peak) peak = e;
    const dd = (peak - e) / peak;
    if (dd > maxDd) maxDd = dd;
  }

  const finalEquity = equity[n - 1];
  const metrics: Metrics = {
    trades: trades.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : null,
    avgWinPct: avgWin,
    avgLossPct: avgLoss,
    riskReward: avgWin !== null && avgLoss !== null && avgLoss !== 0 ? avgWin / Math.abs(avgLoss) : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    expectancyPct: mean(trades.map((t) => t.returnPct)),
    avgBarsHeld: mean(trades.map((t) => t.bars)),
    totalReturnPct: (finalEquity / cfg.initialCapital - 1) * 100,
    buyHoldPct: (bars[n - 1].close / bars[0].close - 1) * 100,
    maxDrawdownPct: maxDd * 100,
    exposurePct: (barsInMarket / n) * 100,
    finalEquity,
  };

  const notes: string[] = [];
  if (trades.length === 0) notes.push("The strategy produced no trades in this period.");
  else if (trades.length < 30) {
    notes.push("Only " + trades.length + " trades. Results from so few trades are statistically weak and can be luck.");
  }
  if (trades.length > 0 && grossLoss === 0) notes.push("There were no losing trades, so profit factor is not defined.");
  if (trades.length > 0 && trades[trades.length - 1].exitReason === "end") {
    notes.push("The last trade was still open at the end of the data and was closed at the final close.");
  }

  const base = bars[0].close;
  return {
    ok: true,
    trades,
    metrics,
    times: bars.map((b) => b.time),
    equity,
    buyHold: bars.map((b) => (cfg.initialCapital * b.close) / base),
    notes,
  };
}

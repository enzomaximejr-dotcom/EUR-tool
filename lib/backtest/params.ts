import type { BacktestConfig } from "./engine";

export type SearchParams = Record<string, string | string[] | undefined>;

export const STRATEGIES = [
  { key: "sma-cross", label: "Moving average crossover" },
  { key: "rsi-reversion", label: "RSI mean reversion" },
  { key: "donchian-breakout", label: "Donchian breakout" },
];

export type FormValues = {
  symbol: string;
  tf: string;
  strategy: string;
  start: string;
  end: string;
  capital: string;
  costBps: string;
  stopPct: string;
  fast: string;
  slow: string;
  rsiPeriod: string;
  oversold: string;
  exitLevel: string;
  entryLen: string;
  exitLen: string;
};

export type ParsedParams =
  | { run: false; values: FormValues }
  | { run: true; values: FormValues; error: string }
  | { run: true; values: FormValues; error: null; symbol: string; tf: string; start: string; end: string; config: BacktestConfig };

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function validDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(s + "T00:00:00Z");
  return !Number.isNaN(t) && isoDay(new Date(t)) === s;
}

function toNum(s: string, min: number, max: number, integer: boolean, label: string): number | string {
  const x = Number(s);
  if (s.trim() === "" || !Number.isFinite(x)) return label + " must be a number.";
  if (integer && !Number.isInteger(x)) return label + " must be a whole number.";
  if (x < min || x > max) return label + " must be between " + min + " and " + max + ".";
  return x;
}

export function parseBacktestParams(sp: SearchParams, now: Date): ParsedParams {
  const end0 = isoDay(now);
  const start0 = isoDay(new Date(now.getTime() - 5 * 365 * 86400000));
  const g = (k: string, d: string) => {
    const v = first(sp[k]);
    return v === undefined ? d : v.trim();
  };
  const values: FormValues = {
    symbol: g("symbol", "AAPL").toUpperCase(),
    tf: g("tf", "1d"),
    strategy: g("strategy", "sma-cross"),
    start: g("start", start0),
    end: g("end", end0),
    capital: g("capital", "10000"),
    costBps: g("costBps", "5"),
    stopPct: g("stopPct", "0"),
    fast: g("fast", "20"),
    slow: g("slow", "50"),
    rsiPeriod: g("rsiPeriod", "14"),
    oversold: g("oversold", "30"),
    exitLevel: g("exitLevel", "55"),
    entryLen: g("entryLen", "20"),
    exitLen: g("exitLen", "10"),
  };

  if (first(sp.run) !== "1") return { run: false, values };

  const fail = (error: string): ParsedParams => ({ run: true, values, error });

  if (!/^[A-Z0-9./-]{1,12}$/.test(values.symbol)) return fail("Symbol must be 1 to 12 letters, digits, dots, dashes or slashes.");
  if (["1h", "4h", "1d", "1w"].indexOf(values.tf) === -1) return fail("Unsupported timeframe.");
  if (!STRATEGIES.some((s) => s.key === values.strategy)) return fail("Unknown strategy.");
  if (!validDay(values.start) || !validDay(values.end)) return fail("Dates must look like 2024-01-31.");
  if (values.start >= values.end) return fail("The start date must be before the end date.");
  if (values.end > end0) return fail("The end date cannot be in the future.");
  if (Date.parse(values.end) - Date.parse(values.start) > 30 * 366 * 86400000) return fail("The date range cannot exceed 30 years.");

  const capital = toNum(values.capital, 100, 100000000, false, "Starting capital");
  if (typeof capital === "string") return fail(capital);
  const costBps = toNum(values.costBps, 0, 500, false, "Cost per side (bps)");
  if (typeof costBps === "string") return fail(costBps);
  const stopPct = toNum(values.stopPct, 0, 50, false, "Stop-loss (%)");
  if (typeof stopPct === "string") return fail(stopPct);

  let strategy: BacktestConfig["strategy"];
  if (values.strategy === "sma-cross") {
    const fast = toNum(values.fast, 2, 100, true, "Fast average");
    if (typeof fast === "string") return fail(fast);
    const slow = toNum(values.slow, 3, 400, true, "Slow average");
    if (typeof slow === "string") return fail(slow);
    if (slow <= fast) return fail("The slow average must be longer than the fast average.");
    strategy = { key: "sma-cross", fast, slow };
  } else if (values.strategy === "rsi-reversion") {
    const period = toNum(values.rsiPeriod, 2, 50, true, "RSI period");
    if (typeof period === "string") return fail(period);
    const oversold = toNum(values.oversold, 1, 49, false, "Oversold level");
    if (typeof oversold === "string") return fail(oversold);
    const exitLevel = toNum(values.exitLevel, 2, 99, false, "Exit level");
    if (typeof exitLevel === "string") return fail(exitLevel);
    if (exitLevel <= oversold) return fail("The exit level must be above the oversold level.");
    strategy = { key: "rsi-reversion", period, oversold, exitLevel };
  } else {
    const entryLen = toNum(values.entryLen, 2, 250, true, "Breakout lookback");
    if (typeof entryLen === "string") return fail(entryLen);
    const exitLen = toNum(values.exitLen, 2, 250, true, "Exit lookback");
    if (typeof exitLen === "string") return fail(exitLen);
    strategy = { key: "donchian-breakout", entryLen, exitLen };
  }

  return {
    run: true,
    values,
    error: null,
    symbol: values.symbol,
    tf: values.tf,
    start: values.start,
    end: values.end,
    config: { strategy, initialCapital: capital, costBps, stopPct },
  };
}

/** One OHLCV bar. `t` = bar OPEN time in epoch ms (UTC). `v` is null when the provider has no volume. */
export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number | null }

export type Timeframe = "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "1d" | "1w" | "1M";

export const TF_MS: Record<Timeframe, number> = {
  "1m": 60_000, "3m": 180_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000,
  "1h": 3_600_000, "2h": 7_200_000, "4h": 14_400_000, "1d": 86_400_000,
  "1w": 604_800_000, "1M": 2_592_000_000, // 1M is nominal (30d); only used for staleness math
};

export type Signal = "EXTREME_SELL" | "SELL" | "WAIT" | "BUY" | "EXTREME_BUY";
export type Direction = "bullish" | "bearish" | "neutral" | "insufficient_data";

/** Indicator output aligned 1:1 with candles. NaN = not enough data yet (never 0). */
export type Series = number[];

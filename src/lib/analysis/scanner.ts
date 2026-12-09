import type { Candle, Timeframe } from "./types.ts";
import { TF_MS } from "./types.ts";
import { adx, atr, bollinger, closes, donchian, last, roc } from "./indicators.ts";
import { structureBreaks } from "./structure.ts";
import { scoreSingleTimeframe } from "./signal.ts";

export type ScanTag = "strong_bullish" | "strong_bearish" | "emerging" | "weakening" | "possible_reversal" | "consolidation" | "breakout_up" | "breakout_down" | "high_momentum" | "none";
export interface DataQuality { score: number; bars: number; invalidBars: number; stale: boolean; reasons: string[] }

/** Validates candles: monotonic time, sane OHLC, enough history, freshness. Score 0 if any bar is invalid. */
export function dataQuality(cd: Candle[], tf: Timeframe, now = Date.now(), requiredBars = 300): DataQuality {
  let invalid = 0;
  cd.forEach((x, i) => {
    const bad = ![x.o, x.h, x.l, x.c].every(Number.isFinite) || x.h < Math.max(x.o, x.c, x.l) || x.l > Math.min(x.o, x.c, x.h) || (i > 0 && x.t <= cd[i - 1].t);
    if (bad) invalid++;
  });
  const stale = cd.length === 0 || now - cd[cd.length - 1].t > 3 * TF_MS[tf];
  const reasons: string[] = [];
  if (invalid) reasons.push(`${invalid} invalid bars`);
  if (stale) reasons.push("data stale");
  if (cd.length < requiredBars) reasons.push(`${cd.length}/${requiredBars} bars of history`);
  return { score: invalid ? 0 : Math.min(1, cd.length / requiredBars) * (stale ? 0.5 : 1), bars: cd.length, invalidBars: invalid, stale, reasons };
}

export interface ScanResult { tf: Timeframe; primary: ScanTag; tags: ScanTag[]; direction: "bullish" | "bearish" | "neutral"; trendStrength: number; adx: number | null; adxChange5: number | null; rankScore: number; quality: DataQuality; reasons: string[] }

/**
 * Trend strength (0-100) = |trend score| x 100, where trend score = EMA/DI vote average scaled by ADX.
 * "Strong" requires >=200 bars, ADX>=25, |trend score|>=0.6 and non-opposing market structure.
 * rankScore = trendStrength x data quality, so thin or stale data cannot top the list.
 */
export function scanAsset(cd: Candle[], tf: Timeframe, now = Date.now()): ScanResult {
  const quality = dataQuality(cd, tf, now);
  const none = (why: string): ScanResult => ({ tf, primary: "none", tags: ["none"], direction: "neutral", trendStrength: 0, adx: null, adxChange5: null, rankScore: 0, quality, reasons: [why] });
  if (quality.invalidBars) return none("invalid candle data");
  if (cd.length < 60) return none(`only ${cd.length} bars`);
  const { comps, ind, structureTrend } = scoreSingleTimeframe(cd), n = cd.length;
  const ts = comps.find((c) => c.name === "trend")?.score;
  if (ts == null) return none("trend not computable");
  const ax = adx(cd).adx, a = last(ax), a5 = ax[n - 6], dA = Number.isFinite(a5) ? a - a5 : NaN;
  const dir = ts >= 0.2 ? "bullish" : ts <= -0.2 ? "bearish" : "neutral";
  const tags: ScanTag[] = [], reasons: string[] = [];

  const dc = donchian(cd, 20), at = atr(cd, 14), c = cd[n - 1].c;
  if (c > dc.upper[n - 2] && at[n - 1] > at[n - 6]) { tags.push("breakout_up"); reasons.push("close above prior 20-bar high with ATR expanding"); }
  else if (c < dc.lower[n - 2] && at[n - 1] > at[n - 6]) { tags.push("breakout_down"); reasons.push("close below prior 20-bar low with ATR expanding"); }
  const ch = structureBreaks(cd).filter((b) => b.kind === "CHoCH" && b.i >= n - 10).pop();
  if (ch) { tags.push("possible_reversal"); reasons.push(`CHoCH ${ch.dir === "bull" ? "up" : "down"} ${n - 1 - ch.i} bars ago (unconfirmed reversal)`); }
  const opposes = (dir === "bullish" && structureTrend === "bearish") || (dir === "bearish" && structureTrend === "bullish");
  if (cd.length >= 200 && a >= 25 && Math.abs(ts) >= 0.6 && !opposes && dir !== "neutral") { tags.push(dir === "bullish" ? "strong_bullish" : "strong_bearish"); reasons.push(`ADX ${a.toFixed(1)}, trend score ${ts.toFixed(2)}, structure ${structureTrend}`); }
  else if (a >= 20 && dA <= -3 && dir !== "neutral") { tags.push("weakening"); reasons.push(`ADX fell ${(-dA).toFixed(1)} over 5 bars`); }
  else if (a >= 15 && a < 25 && dA >= 2 && Math.abs(ts) >= 0.3) { tags.push("emerging"); reasons.push(`ADX ${a.toFixed(1)} and rising`); }
  if (a < 20 && ind.bandwidthPct <= 0.3) { tags.push("consolidation"); reasons.push("low ADX with compressed Bollinger bandwidth"); }
  const r = roc(closes(cd), 10), recent = r.slice(-100).filter(Number.isFinite).map(Math.abs);
  if (recent.length >= 50 && Math.abs(r[n - 1]) >= [...recent].sort((x, y) => x - y)[Math.floor(recent.length * 0.9)]) { tags.push("high_momentum"); reasons.push("10-bar ROC in its top decile of the last 100 bars"); }
  if (!tags.length) tags.push("none");
  const trendStrength = Math.round(Math.abs(ts) * 100);
  return { tf, primary: tags[0], tags, direction: dir, trendStrength, adx: Number.isFinite(a) ? a : null, adxChange5: Number.isFinite(dA) ? dA : null, rankScore: trendStrength * quality.score, quality, reasons };
}

export function rankScans<T extends { scan: ScanResult }>(items: T[]) { return [...items].sort((a, b) => b.scan.rankScore - a.scan.rankScore); }

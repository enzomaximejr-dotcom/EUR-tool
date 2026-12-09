import type { Candle, Direction, Timeframe } from "./types.ts";
import { TF_MS } from "./types.ts";
import { computeSignal, scoreSingleTimeframe, type SignalOptions } from "./signal.ts";

/** Higher timeframes count more. Configurable. */
export const TF_WEIGHT: Record<Timeframe, number> = { "1M": 5, "1w": 4, "1d": 3, "4h": 2, "2h": 1.5, "1h": 1.5, "30m": 1, "15m": 0.8, "5m": 0.5, "3m": 0.4, "1m": 0.3 };
const MIN_BARS = 60;
const dirOf = (s: number): Direction => (s >= 0.2 ? "bullish" : s <= -0.2 ? "bearish" : "neutral");

export interface TfAnalysis { tf: Timeframe; direction: Direction; score: number | null; adx: number | null; structure: string | null; rsi: number | null; bars: number; note?: string }

/** Direction for one timeframe = 40% trend + 35% structure + 25% momentum (whichever are available). */
export function analyzeTimeframe(cd: Candle[] | undefined, tf: Timeframe): TfAnalysis {
  if (!cd || cd.length < MIN_BARS) return { tf, direction: "insufficient_data", score: null, adx: null, structure: null, rsi: null, bars: cd?.length ?? 0, note: cd ? `only ${cd.length} bars` : "no data from provider" };
  const { comps, ind, structureTrend } = scoreSingleTimeframe(cd);
  const w: Record<string, number> = { trend: 0.4, structure: 0.35, momentum: 0.25 };
  const used = comps.filter((c) => c.score !== null && w[c.name]);
  if (!used.length) return { tf, direction: "insufficient_data", score: null, adx: null, structure: null, rsi: null, bars: cd.length };
  const tw = used.reduce((s, c) => s + w[c.name], 0), score = used.reduce((s, c) => s + w[c.name] * c.score!, 0) / tw;
  return { tf, direction: dirOf(score), score, adx: Number.isFinite(ind.adx) ? ind.adx : null, structure: structureTrend, rsi: Number.isFinite(ind.rsi) ? ind.rsi : null, bars: cd.length };
}

export interface Alignment { score: number | null; direction: Direction; higher: Direction; lower: Direction; counts: Record<"bullish" | "bearish" | "neutral", number>; mixed: boolean; summary: string }

/** Honest alignment: reports disagreement between higher and lower timeframes instead of forcing one direction. */
export function alignment(results: TfAnalysis[]): Alignment {
  const ok = results.filter((r) => r.score !== null).sort((a, b) => TF_MS[b.tf] - TF_MS[a.tf]);
  const counts = { bullish: 0, bearish: 0, neutral: 0 };
  ok.forEach((r) => counts[r.direction as keyof typeof counts]++);
  if (ok.length < 2) return { score: null, direction: "insufficient_data", higher: "insufficient_data", lower: "insufficient_data", counts, mixed: false, summary: "Fewer than two timeframes have enough data for an alignment reading." };
  const wavg = (xs: TfAnalysis[]) => xs.reduce((s, r) => s + TF_WEIGHT[r.tf] * r.score!, 0) / xs.reduce((s, r) => s + TF_WEIGHT[r.tf], 0);
  const half = Math.ceil(ok.length / 2), hi = ok.slice(0, half), lo = ok.slice(half);
  const score = wavg(ok), hs = wavg(hi), ls = lo.length ? wavg(lo) : hs;
  const higher = dirOf(hs), lower = dirOf(ls);
  const mixed = (higher === "bullish" && lower === "bearish") || (higher === "bearish" && lower === "bullish");
  const name = (d: Direction) => d;
  const summary = mixed
    ? `Mixed signals. Higher timeframes (${hi.map((r) => r.tf).join(", ")}) are ${name(higher)}, but lower timeframes (${lo.map((r) => r.tf).join(", ")}) are ${name(lower)}, which suggests a ${higher === "bullish" ? "short-term pullback" : "short-term bounce"} against the larger trend rather than a confirmed reversal.`
    : higher === lower && higher !== "neutral"
      ? `Higher and lower timeframes agree: ${higher}.`
      : `No clear alignment: higher timeframes ${higher}, lower timeframes ${lower}.`;
  return { score, direction: dirOf(score), higher, lower, counts, mixed, summary };
}

export function analyzeAsset(byTf: Partial<Record<Timeframe, Candle[]>>, primary: Timeframe, opts: Omit<SignalOptions, "mtfScore" | "mtfDetail"> = {}) {
  const perTimeframe = (Object.keys(byTf) as Timeframe[]).map((tf) => analyzeTimeframe(byTf[tf], tf)).sort((a, b) => TF_MS[b.tf] - TF_MS[a.tf]);
  const align = alignment(perTimeframe);
  const cd = byTf[primary] ?? [];
  const signal = computeSignal(cd, primary, { ...opts, mtfScore: align.score, mtfDetail: align.summary });
  return { perTimeframe, alignment: align, signal };
}

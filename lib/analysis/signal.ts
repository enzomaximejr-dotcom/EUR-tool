import type { Candle, Signal, Timeframe } from "./types.ts";
import { TF_MS } from "./types.ts";
import { adx, atr, bollinger, closes, ema, hasVolume, last, macd, obv, rsi } from "./indicators.ts";
import { classifyStructure, structureBreaks, supportResistance, swings } from "./structure.ts";

export type ComponentName = "trend" | "momentum" | "volume" | "structure" | "mtf" | "economic" | "sentiment";

export interface SignalConfig {
  weights: Record<ComponentName, number>;
  buyThreshold: number;          // |score| needed for BUY/SELL
  extremeThreshold: number;      // |score| needed to be a CANDIDATE for EXTREME_*
  waitIfConflictAbove: number;   // share of weight opposing the lead direction that forces WAIT
  minBars: number;               // below this: no signal at all
  extreme: { minBars: number; minAdx: number; minAgreeing: number; agreeThreshold: number; maxConflict: number; requireMtf: boolean; mtfMin: number; rsiExhaustion: number };
}
export const DEFAULT_CONFIG: SignalConfig = {
  weights: { trend: 0.25, momentum: 0.2, volume: 0.1, structure: 0.2, mtf: 0.15, economic: 0.05, sentiment: 0.05 },
  buyThreshold: 0.2, extremeThreshold: 0.55, waitIfConflictAbove: 0.45, minBars: 60,
  extreme: { minBars: 200, minAdx: 25, minAgreeing: 4, agreeThreshold: 0.25, maxConflict: 0.25, requireMtf: true, mtfMin: 0.3, rsiExhaustion: 80 },
};

export interface ComponentScore { name: ComponentName; score: number | null; weight: number; detail: string }
const clamp = (x: number, a = -1, b = 1) => Math.max(a, Math.min(b, x));
const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "n/a");

export interface Indicators { close: number; ema20: number; ema50: number; ema200: number; rsi: number; macdHist: number; adx: number; plusDI: number; minusDI: number; atr: number; bandwidthPct: number }

/** Single-timeframe, non-MTF component scores. Each score is in [-1, +1] or null if it cannot be computed honestly. */
export function scoreSingleTimeframe(cd: Candle[]) {
  const c = closes(cd), n = c.length;
  const e20 = last(ema(c, 20)), e50 = last(ema(c, 50)), e200 = last(ema(c, 200));
  const r = last(rsi(c)), m = macd(c), hist = last(m.hist), a = last(atr(cd, 14)), ax = adx(cd, 14);
  const adxV = last(ax.adx), pdi = last(ax.plusDI), mdi = last(ax.minusDI), close = c[n - 1];
  const bw = bollinger(c).bandwidth.filter(Number.isFinite).slice(-100);
  const bwPct = bw.length >= 20 ? bw.filter((x) => x <= bw[bw.length - 1]).length / bw.length : NaN;
  const ind: Indicators = { close, ema20: e20, ema50: e50, ema200: e200, rsi: r, macdHist: hist, adx: adxV, plusDI: pdi, minusDI: mdi, atr: a, bandwidthPct: bwPct };

  const comps: Omit<ComponentScore, "weight">[] = [];

  // TREND: EMA alignment + DI direction, scaled by ADX (a weak ADX shrinks the score toward 0)
  const votes: { label: string; v: 1 | -1 }[] = [];
  if (Number.isFinite(e50)) votes.push({ label: "price>EMA50", v: close > e50 ? 1 : -1 });
  if (Number.isFinite(e20) && Number.isFinite(e50)) votes.push({ label: "EMA20>EMA50", v: e20 > e50 ? 1 : -1 });
  if (Number.isFinite(e50) && Number.isFinite(e200)) votes.push({ label: "EMA50>EMA200", v: e50 > e200 ? 1 : -1 });
  if (Number.isFinite(pdi) && Number.isFinite(mdi)) votes.push({ label: "+DI>-DI", v: pdi > mdi ? 1 : -1 });
  if (votes.length >= 3 && Number.isFinite(adxV)) {
    const k = adxV < 15 ? 0.5 : adxV >= 30 ? 1 : 0.5 + (0.5 * (adxV - 15)) / 15;
    const bull = votes.filter((x) => x.v > 0).map((x) => x.label);
    const bear = votes.filter((x) => x.v < 0).map((x) => x.label);
    const sum = votes.reduce((x, y) => x + y.v, 0);
    comps.push({
      name: "trend",
      score: clamp((sum / votes.length) * k),
      detail: `${bull.length}/${votes.length} trend votes bullish. Bullish: ${bull.join(", ") || "none"}. Bearish: ${bear.join(", ") || "none"}. ADX ${f(adxV, 1)}${Number.isFinite(e200) ? "" : " (EMA200 not yet available)"}`,
    });
  } else comps.push({ name: "trend", score: null, detail: "not enough bars for trend readings" });

  // MOMENTUM: RSI distance from 50 and MACD histogram relative to ATR
  if (Number.isFinite(r) && Number.isFinite(hist) && a > 0) {
    const rs = clamp((r - 50) / 20), ms = clamp(hist / (0.2 * a));
    comps.push({ name: "momentum", score: (rs + ms) / 2, detail: `RSI ${f(r, 1)}, MACD histogram ${hist >= 0 ? "positive" : "negative"} (${f(hist, 5)})` });
  } else comps.push({ name: "momentum", score: null, detail: "not enough bars for RSI/MACD" });

  // VOLUME: OBV drift over 20 bars relative to traded volume. Null when the provider has no real volume.
  if (hasVolume(cd) && n > 21) {
    const o = obv(cd), tot = cd.slice(-20).reduce((s, x) => s + x.v!, 0);
    comps.push(tot > 0 ? { name: "volume", score: clamp(((o[n - 1] - o[n - 21]) / tot) * 2), detail: `OBV ${o[n - 1] >= o[n - 21] ? "rising" : "falling"} over last 20 bars` } : { name: "volume", score: null, detail: "zero volume in window" });
  } else comps.push({ name: "volume", score: null, detail: "provider returned no volume for this symbol/timeframe" });

  // STRUCTURE: HH/HL vs LH/LL plus the most recent BOS/CHoCH (last 20 bars)
  const sw = swings(cd), st = classifyStructure(sw), br = structureBreaks(cd);
  if (st.trend === "unknown") comps.push({ name: "structure", score: null, detail: "not enough confirmed swings" });
  else {
    let s = st.trend === "bullish" ? 0.6 : st.trend === "bearish" ? -0.6 : 0;
    const rb = br.filter((b) => b.i >= n - 20).pop();
    if (rb) s += (rb.dir === "bull" ? 1 : -1) * (rb.kind === "CHoCH" ? 0.4 : 0.3);
    comps.push({ name: "structure", score: clamp(s), detail: `${st.trend} structure${rb ? `, ${rb.kind} ${rb.dir === "bull" ? "up" : "down"} ${n - 1 - rb.i} bars ago` : ""}` });
  }
  return { comps, ind, swings: sw, structureTrend: st.trend };
}

export interface SignalOptions {
  config?: SignalConfig;
  mtfScore?: number | null;
  mtfDetail?: string;
  economicScore?: number | null;
  sentimentScore?: number | null;
  /** Extra conflicting-evidence notes from outside this file (for example an oversold weekly RSI). Shown to the user and lower confidence slightly. */
  extraConflicts?: string[];
  now?: number;
  source?: string;
}

export interface SignalResult {
  status: "ok" | "insufficient_data";
  signal: Signal | null;
  score: number | null;           // [-1, +1] weighted evidence
  strength: number | null;        // 0-100 = |score|*100 (NOT a probability)
  confidence: number | null;      // 0-1 heuristic, uncalibrated; null for WAIT / no data
  waitReason?: string;
  extremeBlockedBy: string[];
  components: ComponentScore[];
  supporting: string[]; conflicting: string[]; warnings: string[];
  volatility: { state: "squeeze" | "expansion" | "normal" | "unknown"; atrPct: number; bandwidthPercentile: number };
  levels: { support: number | null; resistance: number | null };
  indicators: Indicators | null;
  timeframe: Timeframe; source: string; barsUsed: number;
  lastCandleTime: number | null;        // when the last candle OPENED (ms)
  lastCandleCloseTime?: number | null;  // when the last candle CLOSED (ms)
  computedAt: number;
  ageMs: number | null;                 // time since the last candle CLOSED
  stale: boolean;
  methodology: string;
}
export const METHODOLOGY = "Weighted evidence score in [-1,+1] from trend (EMA/DI scaled by ADX), momentum (RSI, MACD), volume (OBV, only if real volume), market structure (HH/HL, BOS/CHoCH), multi-timeframe alignment, and economic/sentiment inputs when connected. Unavailable components are excluded and the remaining weights renormalised. EXTREME classes need extra confirmation gates. Components that are near neutral, or that oppose the lead direction, are listed as conflicting evidence and lower confidence. Confidence is a heuristic, not a calibrated probability. Educational analysis, not financial advice.";

export function computeSignal(cd: Candle[], tf: Timeframe, opts: SignalOptions = {}): SignalResult {
  const cfg = opts.config ?? DEFAULT_CONFIG, now = opts.now ?? Date.now(), n = cd.length;
  const lastT = n ? cd[n - 1].t : null;
  // Candle times are OPEN times. Freshness is measured from when the last candle closed.
  const lastClose = lastT === null ? null : lastT + TF_MS[tf];
  const ageMs = lastClose === null ? null : Math.max(0, now - lastClose);
  const base = { timeframe: tf, source: opts.source ?? "unspecified", barsUsed: n, lastCandleTime: lastT, lastCandleCloseTime: lastClose, computedAt: now, ageMs, stale: ageMs !== null && ageMs > 2 * TF_MS[tf], methodology: METHODOLOGY, extremeBlockedBy: [] as string[] };
  if (n < cfg.minBars) return { ...base, status: "insufficient_data", signal: null, score: null, strength: null, confidence: null, waitReason: `Only ${n} bars; at least ${cfg.minBars} required`, components: [], supporting: [], conflicting: [], warnings: [`Insufficient history (${n}/${cfg.minBars} bars)`], volatility: { state: "unknown", atrPct: NaN, bandwidthPercentile: NaN }, levels: { support: null, resistance: null }, indicators: null };

  const { comps, ind, swings: sw, structureTrend } = scoreSingleTimeframe(cd);
  const extra: Omit<ComponentScore, "weight">[] = [
    { name: "mtf", score: opts.mtfScore ?? null, detail: opts.mtfScore == null ? "multi-timeframe data not supplied" : opts.mtfDetail ?? "weighted multi-timeframe trend alignment" },
    { name: "economic", score: opts.economicScore ?? null, detail: opts.economicScore == null ? "economic calendar not connected" : "economic conditions" },
    { name: "sentiment", score: opts.sentimentScore ?? null, detail: opts.sentimentScore == null ? "sentiment source not connected" : "market sentiment" },
  ];
  const components: ComponentScore[] = [...comps, ...extra].map((c) => ({ ...c, weight: cfg.weights[c.name] }));
  const avail = components.filter((c) => c.score !== null), wAvail = avail.reduce((s, c) => s + c.weight, 0);
  const wTotal = components.reduce((s, c) => s + c.weight, 0);
  const warnings: string[] = [];
  if (base.stale) warnings.push(`Data may be stale: the last ${tf} candle closed ${Math.round(ageMs! / 60000)} min ago. If this market is closed (for example at weekends) that is expected.`);
  for (const c of components) if (c.score === null) warnings.push(`${c.name} excluded: ${c.detail}`);

  const score = wAvail > 0 ? avail.reduce((s, c) => s + c.weight * c.score!, 0) / wAvail : 0;
  const dir = Math.sign(score) || 1;
  const opposing = avail.filter((c) => Math.sign(c.score!) === -dir && Math.abs(c.score!) >= 0.2);
  const agreeing = avail.filter((c) => Math.sign(c.score!) === dir && Math.abs(c.score!) >= cfg.extreme.agreeThreshold);
  // Near-neutral components do not confirm the lead direction. They are reported as mixed evidence.
  const mixed = avail.filter((c) => Math.abs(c.score!) < 0.2);
  const conflict = wAvail > 0 ? opposing.reduce((s, c) => s + c.weight, 0) / wAvail : 0;
  const neutralShare = wAvail > 0 ? mixed.reduce((s, c) => s + c.weight, 0) / wAvail : 0;
  const extraConflicts = opts.extraConflicts ?? [];

  const pct = ind.bandwidthPct;
  const vstate = !Number.isFinite(pct) ? "unknown" : pct <= 0.2 ? "squeeze" : pct >= 0.9 ? "expansion" : "normal";
  if (vstate === "squeeze") warnings.push("Volatility squeeze: breakout possible, direction not implied by the squeeze");
  if (vstate === "expansion") warnings.push("Volatility expansion: the move may already be extended");

  let signal: Signal = "WAIT", waitReason: string | undefined;
  const blocked: string[] = [];
  const abs = Math.abs(score);
  if (abs < cfg.buyThreshold) waitReason = `Net evidence (${f(score)}) is inside the neutral band ±${cfg.buyThreshold}`;
  else if (conflict > cfg.waitIfConflictAbove) waitReason = `Conflicting evidence: ${(conflict * 100).toFixed(0)}% of weight opposes the lead direction`;
  else {
    signal = dir > 0 ? "BUY" : "SELL";
    if (abs >= cfg.extremeThreshold) {
      const g = cfg.extreme, mtf = opts.mtfScore;
      if (n < g.minBars) blocked.push(`needs ≥${g.minBars} bars (have ${n})`);
      if (!(ind.adx >= g.minAdx)) blocked.push(`ADX ${f(ind.adx, 1)} < ${g.minAdx}`);
      if (agreeing.length < g.minAgreeing) blocked.push(`only ${agreeing.length} components agree (need ${g.minAgreeing})`);
      if (conflict > g.maxConflict) blocked.push(`conflict ${(conflict * 100).toFixed(0)}% > ${(g.maxConflict * 100).toFixed(0)}%`);
      if (g.requireMtf && (mtf == null || Math.sign(mtf) !== dir || Math.abs(mtf) < g.mtfMin)) blocked.push(mtf == null ? "multi-timeframe confirmation unavailable" : `higher timeframes do not confirm (${f(mtf)})`);
      if ((structureTrend === "bullish" && dir < 0) || (structureTrend === "bearish" && dir > 0)) blocked.push("market structure opposes");
      if ((dir > 0 && ind.rsi >= g.rsiExhaustion) || (dir < 0 && ind.rsi <= 100 - g.rsiExhaustion)) blocked.push(`RSI ${f(ind.rsi, 1)} shows exhaustion`);
      if (blocked.length === 0) signal = dir > 0 ? "EXTREME_BUY" : "EXTREME_SELL";
    }
  }

  // Confidence falls with opposing weight, with the share of near-neutral (non-confirming) weight,
  // with outside conflict notes, with thin history, with missing components and with volatility extremes.
  const dataFactor = clamp(n / 300, 0.3, 1), vol = vstate === "squeeze" || vstate === "expansion" ? 0.85 : 1;
  const mixedFactor = 1 - 0.5 * neutralShare;
  const extraFactor = 1 - 0.05 * Math.min(extraConflicts.length, 4);
  const confidence = signal === "WAIT" ? null : clamp(Math.min(1, abs / 0.8) * (1 - conflict) * mixedFactor * extraFactor * dataFactor * vol * (0.5 + 0.5 * (wAvail / wTotal)), 0, 1);
  const sr = supportResistance(sw, ind.close, 0.5 * ind.atr);
  const sup = sr.filter((l) => l.price < ind.close).sort((a, b) => b.price - a.price)[0]?.price ?? null;
  const res = sr.filter((l) => l.price > ind.close).sort((a, b) => a.price - b.price)[0]?.price ?? null;
  const fmt = (c: ComponentScore) => `${c.name} (${c.score! >= 0 ? "+" : ""}${f(c.score!)}): ${c.detail}`;

  const conflicting = [
    ...opposing.map(fmt),
    ...mixed.map((c) => `mixed, does not confirm the ${dir > 0 ? "bullish" : "bearish"} lead: ${fmt(c)}`),
    ...extraConflicts,
  ];

  return { ...base, status: "ok", signal, score, strength: Math.round(abs * 100), confidence, waitReason, extremeBlockedBy: blocked, components,
    supporting: agreeing.map(fmt), conflicting, warnings,
    volatility: { state: vstate, atrPct: (ind.atr / ind.close) * 100, bandwidthPercentile: pct },
    levels: { support: sup, resistance: res }, indicators: ind };
}

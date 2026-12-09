import type { Candle } from "./types.ts";
import { atr, last } from "./indicators.ts";

export interface Swing { i: number; price: number; type: "high" | "low"; confirmedAt: number }

/**
 * Fractal swings. A swing at bar i is only CONFIRMED `right` bars later (confirmedAt),
 * so nothing here repaints. The most recent `right` bars can never contain a confirmed swing.
 */
export function swings(cd: Candle[], left = 3, right = 3): Swing[] {
  const out: Swing[] = [];
  for (let i = left; i < cd.length - right; i++) {
    let hi = true, lo = true;
    for (let j = i - left; j <= i + right && (hi || lo); j++) {
      if (j === i) continue;
      if (cd[j].h >= cd[i].h) hi = false;
      if (cd[j].l <= cd[i].l) lo = false;
    }
    if (hi) out.push({ i, price: cd[i].h, type: "high", confirmedAt: i + right });
    if (lo) out.push({ i, price: cd[i].l, type: "low", confirmedAt: i + right });
  }
  return out.sort((a, b) => a.i - b.i);
}

export type StructureTrend = "bullish" | "bearish" | "range" | "unknown";
export interface Structure { trend: StructureTrend; lastHigh?: Swing; prevHigh?: Swing; lastLow?: Swing; prevLow?: Swing; hh?: boolean; hl?: boolean; lh?: boolean; ll?: boolean }

/** HH+HL = bullish, LH+LL = bearish, anything else = range. Needs 2 swing highs and 2 swing lows. */
export function classifyStructure(sw: Swing[]): Structure {
  const H = sw.filter((s) => s.type === "high"), L = sw.filter((s) => s.type === "low");
  if (H.length < 2 || L.length < 2) return { trend: "unknown" };
  const [prevHigh, lastHigh] = H.slice(-2), [prevLow, lastLow] = L.slice(-2);
  const hh = lastHigh.price > prevHigh.price, lh = !hh, hl = lastLow.price > prevLow.price, ll = !hl;
  const trend: StructureTrend = hh && hl ? "bullish" : lh && ll ? "bearish" : "range";
  return { trend, lastHigh, prevHigh, lastLow, prevLow, hh, hl, lh, ll };
}

export interface StructureBreak { i: number; kind: "BOS" | "CHoCH"; dir: "bull" | "bear"; level: number; swingIndex: number }

/**
 * Break of Structure / Change of Character, close-based.
 * BOS = close beyond the latest confirmed swing in the direction of the current structure trend.
 * CHoCH = first close beyond a confirmed swing AGAINST the current structure trend.
 * Only swings already confirmed at bar t are used (no lookahead).
 */
export function structureBreaks(cd: Candle[], left = 3, right = 3): StructureBreak[] {
  const sw = swings(cd, left, right), out: StructureBreak[] = [];
  let hi: (Swing & { broken?: boolean }) | undefined, lo: (Swing & { broken?: boolean }) | undefined;
  let trend: 0 | 1 | -1 = 0, k = 0;
  for (let t = 0; t < cd.length; t++) {
    while (k < sw.length && sw[k].confirmedAt <= t) { const s = { ...sw[k++] }; if (s.type === "high") hi = s; else lo = s; }
    if (hi && !hi.broken && cd[t].c > hi.price) {
      out.push({ i: t, kind: trend === -1 ? "CHoCH" : "BOS", dir: "bull", level: hi.price, swingIndex: hi.i });
      hi.broken = true; trend = 1;
    } else if (lo && !lo.broken && cd[t].c < lo.price) {
      out.push({ i: t, kind: trend === 1 ? "CHoCH" : "BOS", dir: "bear", level: lo.price, swingIndex: lo.i });
      lo.broken = true; trend = -1;
    }
  }
  return out;
}

export interface FVG { i: number; dir: "bull" | "bear"; top: number; bottom: number; status: "open" | "partial" | "filled" }
/** Three-candle imbalance. Bull: low[i] > high[i-2]. Gaps smaller than minSize (price units) are ignored. */
export function fairValueGaps(cd: Candle[], minSize = 0): FVG[] {
  const out: FVG[] = [];
  for (let i = 2; i < cd.length; i++) {
    let g: FVG | null = null;
    if (cd[i].l > cd[i - 2].h && cd[i].l - cd[i - 2].h >= minSize) g = { i, dir: "bull", top: cd[i].l, bottom: cd[i - 2].h, status: "open" };
    else if (cd[i].h < cd[i - 2].l && cd[i - 2].l - cd[i].h >= minSize) g = { i, dir: "bear", top: cd[i - 2].l, bottom: cd[i].h, status: "open" };
    if (!g) continue;
    for (let j = i + 1; j < cd.length; j++) {
      if (g.dir === "bull") { if (cd[j].l <= g.bottom) { g.status = "filled"; break; } if (cd[j].l < g.top) g.status = "partial"; }
      else { if (cd[j].h >= g.top) { g.status = "filled"; break; } if (cd[j].h > g.bottom) g.status = "partial"; }
    }
    out.push(g);
  }
  return out;
}

export interface Level { price: number; touches: number; kind: "support" | "resistance" | "both"; lastTouch: number }
/** Clusters confirmed swing prices within `tol`. Kind is relative to the current close. Needs >=2 touches. */
export function supportResistance(sw: Swing[], close: number, tol: number, minTouches = 2): Level[] {
  const cl: { sum: number; n: number; last: number; types: Set<string> }[] = [];
  for (const s of [...sw].sort((a, b) => a.price - b.price)) {
    const c = cl[cl.length - 1];
    if (c && Math.abs(s.price - c.sum / c.n) <= tol) { c.sum += s.price; c.n++; c.last = Math.max(c.last, s.i); c.types.add(s.type); }
    else cl.push({ sum: s.price, n: 1, last: s.i, types: new Set([s.type]) });
  }
  return cl.filter((c) => c.n >= minTouches).map((c) => {
    const price = c.sum / c.n;
    return { price, touches: c.n, lastTouch: c.last, kind: (c.types.size === 2 ? "both" : price < close ? "support" : "resistance") as Level["kind"] };
  });
}

/** Equal highs / equal lows (liquidity pools): >=2 swings of the same type within tol. */
export function liquidityZones(sw: Swing[], tol: number) {
  const f = (type: "high" | "low") => supportResistance(sw.filter((s) => s.type === type), 0, tol, 2).map((l) => ({ price: l.price, touches: l.touches, side: type === "high" ? "buy-side" : "sell-side" as const }));
  return [...f("high"), ...f("low")];
}

export function structureSummary(cd: Candle[], left = 3, right = 3) {
  const sw = swings(cd, left, right), a = last(atr(cd, 14));
  return { swings: sw, structure: classifyStructure(sw), breaks: structureBreaks(cd, left, right), atr: a };
}

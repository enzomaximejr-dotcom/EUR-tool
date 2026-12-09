import type { Candle, Series } from "./types.ts";

const nan = (n: number): Series => new Array<number>(n).fill(NaN);
const fin = Number.isFinite;
export const closes = (c: Candle[]) => c.map((x) => x.c);
export const highs = (c: Candle[]) => c.map((x) => x.h);
export const lows = (c: Candle[]) => c.map((x) => x.l);
export const hasVolume = (c: Candle[]) => c.length > 0 && c.every((x) => x.v !== null && x.v >= 0);

/** Rolling reducer; output is NaN unless the whole window is finite. */
function roll(v: Series, p: number, f: (w: number[]) => number): Series {
  const out = nan(v.length);
  for (let i = p - 1; i < v.length; i++) {
    const w = v.slice(i - p + 1, i + 1);
    if (w.every(fin)) out[i] = f(w);
  }
  return out;
}
export const rollMax = (v: Series, p: number) => roll(v, p, (w) => Math.max(...w));
export const rollMin = (v: Series, p: number) => roll(v, p, (w) => Math.min(...w));

export const sma = (v: Series, p: number) => roll(v, p, (w) => w.reduce((a, b) => a + b, 0) / p);
export const wma = (v: Series, p: number) => {
  const d = (p * (p + 1)) / 2;
  return roll(v, p, (w) => w.reduce((a, x, i) => a + x * (i + 1), 0) / d);
};

/** Recursive smoother seeded with the SMA of the first p finite values. */
function recursive(v: Series, p: number, alpha: number): Series {
  const out = nan(v.length);
  let run = 0, started = false;
  for (let i = 0; i < v.length; i++) {
    if (!started) {
      run = fin(v[i]) ? run + 1 : 0;
      if (run === p) {
        let s = 0;
        for (let j = i - p + 1; j <= i; j++) s += v[j];
        out[i] = s / p; started = true;
      }
    } else out[i] = fin(v[i]) ? out[i - 1] + alpha * (v[i] - out[i - 1]) : out[i - 1];
  }
  return out;
}
export const ema = (v: Series, p: number) => recursive(v, p, 2 / (p + 1));
/** Wilder's smoothing (RMA), used by RSI / ATR / ADX. */
export const rma = (v: Series, p: number) => recursive(v, p, 1 / p);

// ---------- Momentum ----------
export function rsi(c: Series, p = 14): Series {
  const g = nan(c.length), l = nan(c.length);
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g[i] = Math.max(d, 0); l[i] = Math.max(-d, 0); }
  const ag = rma(g, p), al = rma(l, p);
  return c.map((_, i) => !fin(ag[i]) ? NaN : al[i] === 0 ? (ag[i] === 0 ? 50 : 100) : 100 - 100 / (1 + ag[i] / al[i]));
}

export function macd(c: Series, fast = 12, slow = 26, sig = 9) {
  const ef = ema(c, fast), es = ema(c, slow);
  const line = c.map((_, i) => ef[i] - es[i]);
  const signal = ema(line, sig);
  return { line, signal, hist: line.map((x, i) => x - signal[i]) };
}

export function stochastic(cd: Candle[], p = 14, smoothK = 3, smoothD = 3) {
  const hh = rollMax(highs(cd), p), ll = rollMin(lows(cd), p);
  const raw = cd.map((x, i) => (hh[i] === ll[i] ? 50 : ((x.c - ll[i]) / (hh[i] - ll[i])) * 100));
  const k = sma(raw.map((x, i) => (fin(hh[i]) ? x : NaN)), smoothK);
  return { k, d: sma(k, smoothD) };
}

export function cci(cd: Candle[], p = 20): Series {
  const tp = cd.map((x) => (x.h + x.l + x.c) / 3), m = sma(tp, p);
  return tp.map((x, i) => {
    if (!fin(m[i])) return NaN;
    const md = tp.slice(i - p + 1, i + 1).reduce((a, y) => a + Math.abs(y - m[i]), 0) / p;
    return md === 0 ? 0 : (x - m[i]) / (0.015 * md);
  });
}
export function williamsR(cd: Candle[], p = 14): Series {
  const hh = rollMax(highs(cd), p), ll = rollMin(lows(cd), p);
  return cd.map((x, i) => (hh[i] === ll[i] ? -50 : ((hh[i] - x.c) / (hh[i] - ll[i])) * -100));
}
export const roc = (c: Series, p = 12): Series => c.map((x, i) => (i < p || c[i - p] === 0 ? NaN : ((x - c[i - p]) / c[i - p]) * 100));
export const momentum = (c: Series, p = 10): Series => c.map((x, i) => (i < p ? NaN : x - c[i - p]));

// ---------- Volatility ----------
export function trueRange(cd: Candle[]): Series {
  return cd.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - cd[i - 1].c), Math.abs(x.l - cd[i - 1].c))));
}
export const atr = (cd: Candle[], p = 14) => rma(trueRange(cd), p);

export function bollinger(c: Series, p = 20, k = 2) {
  const mid = sma(c, p);
  const sd = c.map((_, i) => {
    if (!fin(mid[i])) return NaN;
    const w = c.slice(i - p + 1, i + 1);
    return Math.sqrt(w.reduce((a, x) => a + (x - mid[i]) ** 2, 0) / p);
  });
  const upper = mid.map((m, i) => m + k * sd[i]), lower = mid.map((m, i) => m - k * sd[i]);
  return { mid, upper, lower, bandwidth: mid.map((m, i) => (m === 0 ? NaN : (upper[i] - lower[i]) / m)) };
}
export function keltner(cd: Candle[], p = 20, atrP = 10, mult = 2) {
  const mid = ema(closes(cd), p), a = atr(cd, atrP);
  return { mid, upper: mid.map((m, i) => m + mult * a[i]), lower: mid.map((m, i) => m - mult * a[i]) };
}
export function donchian(cd: Candle[], p = 20) {
  const upper = rollMax(highs(cd), p), lower = rollMin(lows(cd), p);
  return { upper, lower, mid: upper.map((u, i) => (u + lower[i]) / 2) };
}

// ---------- Trend ----------
export function adx(cd: Candle[], p = 14) {
  const n = cd.length, pdm = nan(n), mdm = nan(n);
  for (let i = 1; i < n; i++) {
    const up = cd[i].h - cd[i - 1].h, dn = cd[i - 1].l - cd[i].l;
    pdm[i] = up > dn && up > 0 ? up : 0; mdm[i] = dn > up && dn > 0 ? dn : 0;
  }
  const a = atr(cd, p), sp = rma(pdm, p), sm = rma(mdm, p);
  const pdi = a.map((x, i) => (x === 0 ? 0 : (100 * sp[i]) / x)), mdi = a.map((x, i) => (x === 0 ? 0 : (100 * sm[i]) / x));
  const dx = pdi.map((x, i) => (x + mdi[i] === 0 ? 0 : (100 * Math.abs(x - mdi[i])) / (x + mdi[i])));
  return { adx: rma(dx.map((x, i) => (fin(a[i]) && fin(sp[i]) ? x : NaN)), p), plusDI: pdi, minusDI: mdi };
}

export function supertrend(cd: Candle[], p = 10, mult = 3) {
  const n = cd.length, a = atr(cd, p), line = nan(n), dir = nan(n);
  let fu = NaN, fl = NaN, d = 1;
  for (let i = 0; i < n; i++) {
    if (!fin(a[i])) continue;
    const hl2 = (cd[i].h + cd[i].l) / 2, ub = hl2 + mult * a[i], lb = hl2 - mult * a[i];
    if (!fin(fu)) { fu = ub; fl = lb; d = cd[i].c >= hl2 ? 1 : -1; }
    else {
      const pc = cd[i - 1].c;
      fu = ub < fu || pc > fu ? ub : fu;
      fl = lb > fl || pc < fl ? lb : fl;
      if (d === -1 && cd[i].c > fu) d = 1; else if (d === 1 && cd[i].c < fl) d = -1;
    }
    line[i] = d === 1 ? fl : fu; dir[i] = d;
  }
  return { line, dir };
}

export function psar(cd: Candle[], step = 0.02, max = 0.2) {
  const n = cd.length, sar = nan(n), dir = nan(n);
  if (n < 2) return { sar, dir };
  let up = cd[1].c >= cd[0].c, af = step, ep = up ? cd[1].h : cd[1].l, s = up ? cd[0].l : cd[0].h;
  for (let i = 1; i < n; i++) {
    s = s + af * (ep - s);
    if (up) {
      s = Math.min(s, cd[i - 1].l, i > 1 ? cd[i - 2].l : cd[i - 1].l);
      if (cd[i].l < s) { up = false; s = ep; ep = cd[i].l; af = step; }
      else if (cd[i].h > ep) { ep = cd[i].h; af = Math.min(af + step, max); }
    } else {
      s = Math.max(s, cd[i - 1].h, i > 1 ? cd[i - 2].h : cd[i - 1].h);
      if (cd[i].h > s) { up = true; s = ep; ep = cd[i].h; af = step; }
      else if (cd[i].l < ep) { ep = cd[i].l; af = Math.min(af + step, max); }
    }
    sar[i] = s; dir[i] = up ? 1 : -1;
  }
  return { sar, dir };
}

/** Cloud values are aligned to the bar they apply to (i.e. already displaced forward); no future projection. */
export function ichimoku(cd: Candle[], t = 9, k = 26, b = 52) {
  const mid = (p: number) => { const h = rollMax(highs(cd), p), l = rollMin(lows(cd), p); return h.map((x, i) => (x + l[i]) / 2); };
  const tenkan = mid(t), kijun = mid(k), spanB0 = mid(b);
  const spanA0 = tenkan.map((x, i) => (x + kijun[i]) / 2);
  const shift = (v: Series) => v.map((_, i) => (i - k >= 0 ? v[i - k] : NaN));
  return { tenkan, kijun, senkouA: shift(spanA0), senkouB: shift(spanB0) };
}

// ---------- Volume (all return NaN series when the provider has no real volume) ----------
export function obv(cd: Candle[]): Series {
  if (!hasVolume(cd)) return nan(cd.length);
  const out = nan(cd.length); out[0] = 0;
  for (let i = 1; i < cd.length; i++) out[i] = out[i - 1] + (cd[i].c > cd[i - 1].c ? cd[i].v! : cd[i].c < cd[i - 1].c ? -cd[i].v! : 0);
  return out;
}
export function mfi(cd: Candle[], p = 14): Series {
  if (!hasVolume(cd)) return nan(cd.length);
  const tp = cd.map((x) => (x.h + x.l + x.c) / 3), pos = nan(cd.length), neg = nan(cd.length);
  for (let i = 1; i < cd.length; i++) { const f = tp[i] * cd[i].v!; pos[i] = tp[i] > tp[i - 1] ? f : 0; neg[i] = tp[i] < tp[i - 1] ? f : 0; }
  const ps = roll(pos, p, (w) => w.reduce((a, b) => a + b, 0)), ns = roll(neg, p, (w) => w.reduce((a, b) => a + b, 0));
  return ps.map((x, i) => (!fin(x) ? NaN : ns[i] === 0 ? 100 : 100 - 100 / (1 + x / ns[i])));
}
export function accumDist(cd: Candle[]): Series {
  if (!hasVolume(cd)) return nan(cd.length);
  let s = 0;
  return cd.map((x) => { const r = x.h - x.l; s += r === 0 ? 0 : (((x.c - x.l) - (x.h - x.c)) / r) * x.v!; return s; });
}
/** Session VWAP anchored to the UTC day. Only meaningful on intraday timeframes with real volume. */
export function vwap(cd: Candle[]): Series {
  if (!hasVolume(cd)) return nan(cd.length);
  let pv = 0, vv = 0, day = -1;
  return cd.map((x) => {
    const d = Math.floor(x.t / 86_400_000);
    if (d !== day) { day = d; pv = 0; vv = 0; }
    pv += ((x.h + x.l + x.c) / 3) * x.v!; vv += x.v!;
    return vv === 0 ? NaN : pv / vv;
  });
}
export const last = (s: Series) => s[s.length - 1];

import type { Candle } from "../lib/providers/coingecko";
import { formatUsd } from "../lib/format";

function label(ms: number, intraday: boolean): string {
  const opts: Intl.DateTimeFormatOptions = intraday
    ? { timeZone: "Africa/Kigali", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
    : { timeZone: "Africa/Kigali", day: "2-digit", month: "short", year: "2-digit" };
  return new Date(ms).toLocaleString("en-GB", opts);
}

export default function CandleChart({ candles, intraday }: { candles: Candle[]; intraday: boolean }) {
  const W = 900;
  const H = 420;
  const padL = 78;
  const padR = 10;
  const padT = 10;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let min = Infinity;
  let max = -Infinity;
  for (const c of candles) {
    if (c.low < min) min = c.low;
    if (c.high > max) max = c.high;
  }
  if (!(max > min)) {
    const pad = max === 0 ? 1 : Math.abs(max) * 0.01;
    min -= pad;
    max += pad;
  }
  const span = max - min;
  const lo = min - span * 0.05;
  const hi = max + span * 0.05;

  const y = (p: number) => padT + (1 - (p - lo) / (hi - lo)) * plotH;
  const step = plotW / candles.length;
  const bodyW = Math.max(1, step * 0.65);
  const cx = (i: number) => padL + step * i + step / 2;

  const grid: number[] = [];
  for (let i = 0; i < 5; i++) grid.push(lo + ((hi - lo) * i) / 4);

  const every = Math.max(1, Math.ceil(candles.length / 6));
  const ticks: number[] = [];
  for (let i = 0; i < candles.length; i += every) ticks.push(i);

  return (
    <svg
      viewBox={"0 0 " + W + " " + H}
      className="w-full"
      role="img"
      aria-label="Candlestick chart"
    >
      {grid.map((p) => (
        <g key={p}>
          <line x1={padL} x2={W - padR} y1={y(p)} y2={y(p)} stroke="#1f2937" strokeWidth={1} />
          <text x={padL - 6} y={y(p) + 4} textAnchor="end" fontSize={11} fill="#737373">
            {formatUsd(p)}
          </text>
        </g>
      ))}

      {ticks.map((i) => (
        <text key={i} x={cx(i)} y={H - 10} textAnchor="middle" fontSize={10} fill="#737373">
          {label(candles[i].time, intraday)}
        </text>
      ))}

      {candles.map((c, i) => {
        const up = c.close >= c.open;
        const color = up ? "#22c55e" : "#ef4444";
        const top = y(Math.max(c.open, c.close));
        const bottom = y(Math.min(c.open, c.close));
        return (
          <g key={c.time}>
            <line x1={cx(i)} x2={cx(i)} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth={1} />
            <rect
              x={cx(i) - bodyW / 2}
              y={top}
              width={bodyW}
              height={Math.max(1, bottom - top)}
              fill={color}
            />
          </g>
        );
      })}
    </svg>
  );
}

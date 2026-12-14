import { formatUsd } from "../lib/format";

export default function EquityChart({
  times,
  equity,
  buyHold,
  withTime,
}: {
  times: number[];
  equity: number[];
  buyHold: number[];
  withTime: boolean;
}) {
  const W = 900;
  const H = 320;
  const padL = 80;
  const padR = 10;
  const padT = 10;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = equity.length;

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    if (equity[i] < min) min = equity[i];
    if (equity[i] > max) max = equity[i];
    if (buyHold[i] < min) min = buyHold[i];
    if (buyHold[i] > max) max = buyHold[i];
  }
  if (!(max > min)) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const lo = min - span * 0.05;
  const hi = max + span * 0.05;

  const x = (i: number) => padL + (n <= 1 ? 0 : (i / (n - 1)) * plotW);
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * plotH;
  const line = (xs: number[]) => xs.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" ");

  const grid: number[] = [];
  for (let i = 0; i < 5; i++) grid.push(lo + ((hi - lo) * i) / 4);

  const fmt = (ms: number) => {
    const iso = new Date(ms).toISOString();
    return withTime ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10);
  };

  return (
    <svg viewBox={"0 0 " + W + " " + H} className="w-full" role="img" aria-label="Equity curve">
      {grid.map((v) => (
        <g key={v}>
          <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="#1f2937" strokeWidth={1} />
          <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#737373">
            {formatUsd(v)}
          </text>
        </g>
      ))}
      <polyline points={line(buyHold)} fill="none" stroke="#737373" strokeWidth={1.5} />
      <polyline points={line(equity)} fill="none" stroke="#22c55e" strokeWidth={2} />
      <text x={padL} y={H - 8} fontSize={10} fill="#737373">
        {n > 0 ? fmt(times[0]) : ""}
      </text>
      <text x={W - padR} y={H - 8} textAnchor="end" fontSize={10} fill="#737373">
        {n > 0 ? fmt(times[n - 1]) : ""}
      </text>
    </svg>
  );
}

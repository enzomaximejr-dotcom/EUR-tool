"use client";
import { useState } from "react";

const FIELDS = [
  ["entry", "Entry price"],
  ["swing", "Stop reference: swing low (buy) or swing high (sell)"],
  ["buffer", "Buffer beyond the swing (price units, e.g. 0.0005)"],
  ["barrier", "Next resistance (buy) or support (sell), optional"],
] as const;

export default function StopTargetPlanner() {
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [v, setV] = useState({ entry: "", swing: "", buffer: "", barrier: "" });

  const dir = side === "buy" ? 1 : -1;
  const entry = parseFloat(v.entry);
  const swing = parseFloat(v.swing);
  const buffer = Math.abs(parseFloat(v.buffer) || 0);
  const barrier = parseFloat(v.barrier);
  const stop = swing - dir * buffer;
  const risk = (entry - stop) * dir;
  const ready = entry > 0 && swing > 0;
  const valid = ready && (entry - swing) * dir > 0;
  const reward = (barrier - entry) * dir;
  const show = (n: number) => Number(n.toPrecision(7));
  const input = "w-full rounded border border-neutral-700 bg-neutral-900 p-2";

  return (
    <section className="space-y-3 rounded-lg border border-neutral-800 p-4">
      <h2 className="font-bold">Where to place stop loss and take profit</h2>
      <select className={input} value={side} onChange={(e) => setSide(e.target.value as "buy" | "sell")}>
        <option value="buy">Buy (long)</option>
        <option value="sell">Sell (short)</option>
      </select>
      {FIELDS.map(([name, label]) => (
        <label key={name} className="block text-sm text-neutral-400">
          {label}
          <input className={input} inputMode="decimal" value={v[name]}
            onChange={(e) => setV({ ...v, [name]: e.target.value })} />
        </label>
      ))}
      {ready && !valid && (
        <p className="text-red-400">The swing must be {side === "buy" ? "below" : "above"} your entry.</p>
      )}
      {valid && (
        <div className="space-y-1 font-mono text-sm">
          <p className="text-red-400">Stop loss: {show(stop)}</p>
          {[1.5, 2, 3].map((r) => (
            <p key={r} className="text-green-400">Take profit {r}R: {show(entry + dir * risk * r)}</p>
          ))}
          {reward > 0 && (
            <p className="text-neutral-300">
              The level at {show(barrier)} gives {(reward / risk).toFixed(2)}R.
              {reward / risk < 1.5 ? " That is under 1.5R, so consider skipping the trade." : " Consider taking profit just before it."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

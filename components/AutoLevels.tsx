"use client";
import { useState } from "react";

type Props = {
  pair: string | null; // set in forex mode, otherwise the user types a symbol
  entry: string;
  onFill: (entry: string, stop: string, target: string) => void;
};

export default function AutoLevels({ pair, entry, onFill }: Props) {
  const [symbol, setSymbol] = useState("");
  const [interval, setTimeframe] = useState("1h");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const box = "rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200";

  async function fill(dir: 1 | -1) {
    setBusy(true);
    setMessage("Loading...");
    try {
      const res = await fetch(`/api/levels?symbol=${encodeURIComponent(pair ?? symbol)}&interval=${interval}`);
      const data: any = await res.json();
      if (!res.ok) return setMessage(data.error);
      const price = Number(entry) > 0 ? Number(entry) : data.price;
      const risk = data.atr * 1.5;
      const places = price >= 1000 ? 2 : price >= 10 ? 3 : 5;
      const f = (n: number) => n.toFixed(places);
      const stop = f(price - dir * risk);
      const target = f(price + dir * risk * 2);
      onFill(String(price), stop, target);
      setMessage(`${dir === 1 ? "BUY" : "SELL"} at ${price}: stop loss ${stop}, take profit ${target}. Latest data price: ${data.price}.`);
    } catch {
      setMessage("Could not load market data.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {pair === null && (
          <input className={box} value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol, e.g. BTC/USD" />
        )}
        <select className={box} value={interval} onChange={(e) => setTimeframe(e.target.value)}>
          <option value="15min">15 min</option>
          <option value="1h">1 hour</option>
          <option value="4h">4 hours</option>
          <option value="1day">1 day</option>
        </select>
        <button disabled={busy} onClick={() => fill(1)} className="rounded bg-green-700 px-4 py-1.5 text-sm text-white">Buy</button>
        <button disabled={busy} onClick={() => fill(-1)} className="rounded bg-red-700 px-4 py-1.5 text-sm text-white">Sell</button>
      </div>
      {message && <p className="text-sm text-neutral-300">{message}</p>}
    </div>
  );
}

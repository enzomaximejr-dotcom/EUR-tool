"use client";

import { useMemo, useState } from "react";
import Panel from "./Panel";
import AutoLevels from "./AutoLevels";
import { autoQuoteToAccount, calcCfd, calcForex, calcSpot, type Common, type RiskResult } from "../lib/risk";

type Mode = "forex" | "spot" | "cfd";
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const fmt = (n: number | null | undefined, d = 2) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "n/a");

function Field({ label, value, onChange, hint, placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; placeholder?: string }) {
  return (
    <label className="text-xs text-neutral-400">
      {label}
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" placeholder={placeholder}
        className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200" />
      {hint ? <span className="mt-0.5 block text-[11px] text-neutral-600">{hint}</span> : null}
    </label>
  );
}

export default function RiskCalculator() {
  const [mode, setMode] = useState<Mode>("forex");
  const [account, setAccount] = useState("USD");
  const [balance, setBalance] = useState("10000");
  const [riskPct, setRiskPct] = useState("1");
  const [entry, setEntry] = useState("");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [costs, setCosts] = useState("0");
  // forex
  const [pair, setPair] = useState("EUR/USD");
  const [pipOverride, setPipOverride] = useState("");
  const [contract, setContract] = useState("100000");
  const [convManual, setConvManual] = useState("");
  // shared lot settings
  const [lotStep, setLotStep] = useState("0.01");
  const [minLot, setMinLot] = useState("0.01");
  // cfd
  const [valuePerUnit, setValuePerUnit] = useState("");

  const [base, quote] = pair.toUpperCase().split("/").map((s) => s.trim());
  const pairOk = Boolean(base && quote && base.length >= 3 && quote.length >= 3);
  const autoPip = quote === "JPY" ? 0.01 : 0.0001;
  const e = num(entry);
  const auto = pairOk ? autoQuoteToAccount(account.trim(), base, quote, e) : null;

  const result: RiskResult | null = useMemo(() => {
    if (!Number.isFinite(num(entry)) || !Number.isFinite(num(stop))) return null;
    const c: Common = { balance: num(balance), riskPct: num(riskPct), entry: num(entry), stop: num(stop), target: Number.isFinite(num(target)) ? num(target) : null, costs: costs.trim() === "" ? 0 : num(costs) };
    if (mode === "spot") return calcSpot(c);
    if (mode === "cfd") return calcCfd(c, num(valuePerUnit), num(lotStep), num(minLot));
    if (!pairOk) return { ok: false, errors: ["Enter the pair as BASE/QUOTE, for example EUR/USD."] };
    return calcForex(c, { pipSize: pipOverride.trim() ? num(pipOverride) : autoPip, contractSize: num(contract), quoteToAccount: auto ?? num(convManual), lotStep: num(lotStep), minLot: num(minLot) });
  }, [mode, balance, riskPct, entry, stop, target, costs, pairOk, pipOverride, autoPip, contract, auto, convManual, lotStep, minLot, valuePerUnit]);

  const tabs: [Mode, string][] = [["forex", "Forex"], ["spot", "Stocks & crypto"], ["cfd", "Indices, metals & CFDs"]];

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Instrument type">
        <div className="flex flex-wrap gap-1">
          {tabs.map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={"rounded px-3 py-1.5 text-sm " + (mode === k ? "bg-neutral-700 text-green-400" : "bg-neutral-900 text-neutral-400 hover:text-white")}>{l}</button>
          ))}
        </div>
      </Panel>

      <Panel title="Trade">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Field label="Account currency" value={account} onChange={setAccount} placeholder="USD" />
          <Field label="Account balance" value={balance} onChange={setBalance} />
          <Field label="Risk per trade (%)" value={riskPct} onChange={setRiskPct} />
          <Field label="Costs (account currency)" value={costs} onChange={setCosts} hint="Spread, commission, fees" />
          <Field label="Entry price" value={entry} onChange={setEntry} />
          <Field label="Stop-loss price" value={stop} onChange={setStop} hint="Below entry = long, above = short" />
          <Field label="Take-profit price (optional)" value={target} onChange={setTarget} />
        </div>

        <AutoLevels pair={mode === "forex" ? pair : null} entry={entry}
          onFill={(a, b, c) => { setEntry(a); setStop(b); setTarget(c); }} />

        {mode === "forex" ? (
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label="Pair" value={pair} onChange={setPair} placeholder="EUR/USD" />
            <Field label="Pip size" value={pipOverride} onChange={setPipOverride} placeholder={String(autoPip)} hint="Blank = automatic (0.01 for JPY pairs)" />
            <Field label="Contract size (units per lot)" value={contract} onChange={setContract} />
            {auto !== null ? (
              <div className="text-xs text-neutral-400">Quote to account rate<div className="mt-1 rounded border border-neutral-800 px-2 py-1 text-sm text-neutral-300">{auto.toFixed(6)} (automatic)</div></div>
            ) : (
              <Field label={"1 " + (quote || "quote") + " = ? " + (account || "account")} value={convManual} onChange={setConvManual} hint="Needed because the quote currency differs from your account currency" />
            )}
            <Field label="Lot step" value={lotStep} onChange={setLotStep} />
            <Field label="Minimum lot" value={minLot} onChange={setMinLot} />
          </div>
        ) : null}

        {mode === "cfd" ? (
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field label={"Value of a 1.00 price move for 1 lot (" + (account || "account") + ")"} value={valuePerUnit} onChange={setValuePerUnit} hint="From your broker's contract specification, e.g. 100 for gold if 1 lot = 100 oz and the account is in USD" />
            <Field label="Lot step" value={lotStep} onChange={setLotStep} />
            <Field label="Minimum lot" value={minLot} onChange={setMinLot} />
          </div>
        ) : null}
      </Panel>

      <Panel title="Result">
        {result === null ? (
          <p className="text-sm text-neutral-500">Enter an entry price and a stop-loss price to see the position size.</p>
        ) : !result.ok ? (
          <ul className="space-y-1 text-sm text-amber-400">{result.errors.map((x, i) => <li key={i}>{x}</li>)}</ul>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Direction</div><div className={"text-sm font-bold " + (result.side === "long" ? "text-green-400" : "text-red-400")}>{result.side.toUpperCase()}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Position size</div><div className="text-sm font-bold text-neutral-100">{result.sizeUnit === "lots" ? fmt(result.size, 2) + " lots" : fmt(result.size, 4) + " units"}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Risk at stop-loss</div><div className="text-sm font-bold text-red-400">{fmt(result.lossAtStop)} {account}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Profit at take-profit</div><div className="text-sm font-bold text-green-400">{result.profitAtTarget === null ? "n/a" : fmt(result.profitAtTarget) + " " + account}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Reward : risk</div><div className="text-sm text-neutral-200">{result.rr === null ? "n/a" : "1 : " + fmt(result.rr)}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Break-even win rate</div><div className="text-sm text-neutral-200">{result.breakEvenWinRate === null ? "n/a" : fmt(result.breakEvenWinRate, 1) + "%"}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">Stop distance</div><div className="text-sm text-neutral-200">{result.stopPips === null ? fmt(result.stopDistance, 5) : fmt(result.stopPips, 1) + " pips"}</div></div>
              <div className="rounded border border-neutral-800 p-2"><div className="text-xs text-neutral-500">{result.positionValue !== null ? "Position value" : "Intended risk"}</div><div className="text-sm text-neutral-200">{fmt(result.positionValue ?? result.riskAmount)} {account}</div></div>
            </div>
            {result.warnings.length > 0 ? <ul className="space-y-1 text-xs text-amber-400">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul> : null}
          </div>
        )}
        <p className="mt-3 text-xs text-neutral-600">
          Results depend on the instrument&apos;s specification, contract size, pip definition and your account currency. Check them with your broker before trading. Break-even win rate
          ignores costs. Margin, swaps and slippage are not modelled. This is a calculation tool, not financial advice.
        </p>
      </Panel>
    </div>
  );
}

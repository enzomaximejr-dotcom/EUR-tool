// Position sizing maths. Pure functions, no network. Results depend on instrument specs, contract sizes and account currency.
export type Side = "long" | "short";

export type Common = {
  balance: number;
  riskPct: number;
  entry: number;
  stop: number;
  target: number | null;
  costs: number; // total estimated costs in account currency (spread, commission, fees)
};

export type RiskResult =
  | {
      ok: true;
      side: Side;
      riskAmount: number;      // intended risk in account currency
      stopDistance: number;    // price units
      stopPips: number | null; // forex only
      targetPips: number | null;
      size: number;            // lots (forex/cfd) or units (spot)
      sizeUnit: "lots" | "units";
      units: number;           // underlying units
      lossAtStop: number;      // account currency, includes costs
      profitAtTarget: number | null; // account currency, after costs
      rr: number | null;       // gross reward:risk by price distance
      breakEvenWinRate: number | null; // percent, ignores costs
      positionValue: number | null;    // spot only
      warnings: string[];
    }
  | { ok: false; errors: string[] };

function validate(c: Common): { side: Side | null; errors: string[] } {
  const errors: string[] = [];
  const pos = (n: number) => Number.isFinite(n) && n > 0;
  if (!pos(c.balance)) errors.push("Account balance must be greater than 0.");
  if (!(Number.isFinite(c.riskPct) && c.riskPct > 0 && c.riskPct <= 100)) errors.push("Risk percentage must be between 0 and 100.");
  if (!pos(c.entry)) errors.push("Entry price must be greater than 0.");
  if (!pos(c.stop)) errors.push("Stop-loss price must be greater than 0.");
  if (!Number.isFinite(c.costs) || c.costs < 0) errors.push("Costs cannot be negative.");
  if (errors.length) return { side: null, errors };
  if (c.stop === c.entry) return { side: null, errors: ["Stop-loss cannot equal the entry price."] };
  const side: Side = c.stop < c.entry ? "long" : "short";
  if (c.target !== null) {
    if (!pos(c.target)) errors.push("Take-profit must be greater than 0.");
    else if ((side === "long" && c.target <= c.entry) || (side === "short" && c.target >= c.entry)) {
      errors.push("Take-profit must be " + (side === "long" ? "above" : "below") + " the entry for a " + side + " trade.");
    }
  }
  return { side, errors };
}

function finish(c: Common, side: Side, size: number, unit: "lots" | "units", units: number, perPriceUnit: number, extra: { stopPips?: number; targetPips?: number; positionValue?: number; warnings: string[] }): RiskResult {
  const stopDistance = Math.abs(c.entry - c.stop);
  const lossAtStop = stopDistance * perPriceUnit + c.costs;
  const reward = c.target === null ? null : Math.abs(c.target - c.entry);
  const profit = reward === null ? null : reward * perPriceUnit - c.costs;
  const rr = reward === null ? null : reward / stopDistance;
  const warnings = [...extra.warnings];
  if (c.riskPct > 2) warnings.push("Risk is above 2% of the account per trade. Many traders keep it at 1-2% or less; this is a general guideline, not advice.");
  if (profit !== null && profit <= 0) warnings.push("After costs this trade has no profit at the take-profit level.");
  return {
    ok: true, side, riskAmount: (c.balance * c.riskPct) / 100, stopDistance, stopPips: extra.stopPips ?? null, targetPips: extra.targetPips ?? null,
    size, sizeUnit: unit, units, lossAtStop, profitAtTarget: profit, rr, breakEvenWinRate: rr === null ? null : 100 / (1 + rr),
    positionValue: extra.positionValue ?? null, warnings,
  };
}

/** Stocks and crypto: size in units. Does not model margin or leverage. */
export function calcSpot(c: Common): RiskResult {
  const v = validate(c);
  if (!v.side || v.errors.length) return { ok: false, errors: v.errors };
  const risk = (c.balance * c.riskPct) / 100 - c.costs;
  if (risk <= 0) return { ok: false, errors: ["Costs are as large as the risk amount, so no position size works."] };
  const dist = Math.abs(c.entry - c.stop);
  const units = risk / dist;
  const value = units * c.entry;
  const warnings: string[] = [];
  if (value > c.balance) warnings.push("Position value exceeds your balance, so this needs leverage or margin. Margin is not calculated here.");
  return finish(c, v.side, units, "units", units, units, { positionValue: value, warnings });
}

export type ForexSpec = { pipSize: number; contractSize: number; quoteToAccount: number; lotStep: number; minLot: number };

/** Forex: size in lots. quoteToAccount = how many account-currency units one quote-currency unit is worth. */
export function calcForex(c: Common, f: ForexSpec): RiskResult {
  const v = validate(c);
  if (!v.side || v.errors.length) return { ok: false, errors: v.errors };
  const errors: string[] = [];
  if (!(f.pipSize > 0)) errors.push("Pip size must be greater than 0.");
  if (!(f.contractSize > 0)) errors.push("Contract size must be greater than 0.");
  if (!(f.quoteToAccount > 0)) errors.push("Enter the quote-currency to account-currency rate.");
  if (!(f.lotStep > 0) || !(f.minLot > 0)) errors.push("Lot step and minimum lot must be greater than 0.");
  if (errors.length) return { ok: false, errors };
  const risk = (c.balance * c.riskPct) / 100 - c.costs;
  if (risk <= 0) return { ok: false, errors: ["Costs are as large as the risk amount, so no position size works."] };
  const stopPips = Math.abs(c.entry - c.stop) / f.pipSize;
  const pipValuePerLot = f.contractSize * f.pipSize * f.quoteToAccount; // account currency per pip per 1 lot
  const rawLots = risk / (stopPips * pipValuePerLot);
  const lots = Math.floor(rawLots / f.lotStep + 1e-9) * f.lotStep;
  if (lots < f.minLot) {
    const minRisk = f.minLot * stopPips * pipValuePerLot + c.costs;
    return { ok: false, errors: ["The risk amount is too small for the minimum lot size (" + f.minLot + "). The minimum lot would risk about " + minRisk.toFixed(2) + " in account currency. Widen the risk, tighten the stop, or use a smaller-lot account."] };
  }
  const rounded = Math.round(lots * 1e8) / 1e8;
  const perPriceUnit = (rounded * f.contractSize) * f.quoteToAccount;
  const targetPips = c.target === null ? undefined : Math.abs(c.target - c.entry) / f.pipSize;
  const warnings: string[] = [];
  if (rounded < rawLots - 1e-9) warnings.push("Size was rounded down to the lot step, so the real risk is slightly below the target.");
  return finish(c, v.side, rounded, "lots", rounded * f.contractSize, perPriceUnit, { stopPips, targetPips, warnings });
}

/** Indices, metals, commodities and other CFDs. valuePerPriceUnitPerLot = account currency gained or lost per 1.00 price move for 1 lot. */
export function calcCfd(c: Common, valuePerPriceUnitPerLot: number, lotStep: number, minLot: number): RiskResult {
  const v = validate(c);
  if (!v.side || v.errors.length) return { ok: false, errors: v.errors };
  if (!(valuePerPriceUnitPerLot > 0)) return { ok: false, errors: ["Enter the value of a 1.00 price move for 1 lot (check your broker's contract specification)."] };
  if (!(lotStep > 0) || !(minLot > 0)) return { ok: false, errors: ["Lot step and minimum lot must be greater than 0."] };
  const risk = (c.balance * c.riskPct) / 100 - c.costs;
  if (risk <= 0) return { ok: false, errors: ["Costs are as large as the risk amount, so no position size works."] };
  const dist = Math.abs(c.entry - c.stop);
  const rawLots = risk / (dist * valuePerPriceUnitPerLot);
  const lots = Math.round((Math.floor(rawLots / lotStep + 1e-9) * lotStep) * 1e8) / 1e8;
  if (lots < minLot) {
    const minRisk = minLot * dist * valuePerPriceUnitPerLot + c.costs;
    return { ok: false, errors: ["The risk amount is too small for the minimum lot size (" + minLot + "). The minimum lot would risk about " + minRisk.toFixed(2) + " in account currency."] };
  }
  const warnings: string[] = [];
  if (lots < rawLots - 1e-9) warnings.push("Size was rounded down to the lot step, so the real risk is slightly below the target.");
  return finish(c, v.side, lots, "lots", lots, lots * valuePerPriceUnitPerLot, { warnings });
}

/** Suggests the quote->account conversion when it can be derived without an outside rate. */
export function autoQuoteToAccount(account: string, base: string, quote: string, entry: number): number | null {
  const a = account.toUpperCase(), b = base.toUpperCase(), q = quote.toUpperCase();
  if (a === q) return 1;
  if (a === b && entry > 0) return 1 / entry;
  return null;
}

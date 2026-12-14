export type SignalKey = "EXTREME_SELL" | "SELL" | "WAIT" | "BUY" | "EXTREME_BUY";

export type SignalLevel = {
  key: SignalKey;
  label: string;
  badge: string;
  meaning: string;
};

export const SIGNALS: SignalLevel[] = [
  { key: "EXTREME_SELL", label: "EXTREME SELL", badge: "bg-red-900 text-red-100", meaning: "Strong bearish confirmation across trend, momentum, structure and higher timeframes." },
  { key: "SELL", label: "SELL", badge: "bg-red-600 text-white", meaning: "Bearish evidence outweighs bullish evidence." },
  { key: "WAIT", label: "WAIT", badge: "bg-amber-500 text-black", meaning: "Evidence is mixed or too weak to act on." },
  { key: "BUY", label: "BUY", badge: "bg-green-600 text-white", meaning: "Bullish evidence outweighs bearish evidence." },
  { key: "EXTREME_BUY", label: "EXTREME BUY", badge: "bg-green-400 text-black", meaning: "Strong bullish confirmation across trend, momentum, structure and higher timeframes." },
];

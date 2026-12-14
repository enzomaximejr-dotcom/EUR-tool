"use client";

// app/ai-analyst/page.tsx

import { useState } from "react";

type Reply = {
  answer: string;
  symbol: string | null;
  usedData: boolean;
  note: string | null;
};

const EXAMPLES = [
  { symbol: "SPY", q: "What do the trend and momentum readings say right now?" },
  { symbol: "GLD", q: "Is price stretched, and what would confirm a pullback?" },
  { symbol: "", q: "Explain how RSI divergence works and when it fails." },
];

export default function AiAnalystPage() {
  const [symbol, setSymbol] = useState("");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);

  async function ask(e?: React.FormEvent) {
    e?.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setReply(null);
    try {
      const res = await fetch("/api/ai-analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, symbol }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error ?? "Something went wrong.");
      else setReply(json as Reply);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">AI analyst</h1>
        <p className="mt-1 max-w-3xl text-sm opacity-70">
          Ask about a market or a concept. Enter a symbol and the analyst reads the daily price
          history (trend, RSI, 20-day range) before it answers. Without a symbol it answers
          concept questions only and has no live data. Stocks and ETFs work on the free data plan.
        </p>
      </div>

      <form onSubmit={ask} className="max-w-3xl space-y-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="symbol" className="text-sm font-medium">
            Symbol (optional)
          </label>
          <input
            id="symbol"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            placeholder="SPY"
            maxLength={12}
            className="w-40 rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="question" className="text-sm font-medium">
            Question
          </label>
          <textarea
            id="question"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="What do the trend and momentum readings say right now?"
            className="rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
          <span className="text-xs opacity-60">{question.length}/500</span>
        </div>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="rounded bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20 disabled:opacity-50"
        >
          {loading ? "Analysing..." : "Ask the analyst"}
        </button>
      </form>

      <div className="flex max-w-3xl flex-wrap gap-2 text-sm">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.q}
            type="button"
            onClick={() => {
              setSymbol(ex.symbol);
              setQuestion(ex.q);
            }}
            className="rounded border border-white/10 px-3 py-1 text-left hover:bg-white/5"
          >
            {ex.symbol ? `${ex.symbol}: ` : ""}
            {ex.q}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="max-w-3xl text-sm text-red-500">
          {error}
        </p>
      )}

      {reply && (
        <section className="max-w-3xl rounded border border-white/10 p-4" aria-live="polite">
          <h2 className="text-lg font-medium">
            {reply.symbol ? `Analysis of ${reply.symbol}` : "Answer"}
          </h2>
          <p className="mt-1 text-xs opacity-60">
            {reply.usedData
              ? "Based on daily price data from Twelve Data."
              : reply.note
                ? `No live data used: ${reply.note}`
                : "No live data used."}
          </p>
          <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{reply.answer}</div>
        </section>
      )}

      <p className="max-w-3xl text-xs opacity-60">
        Educational analysis only. Not personalised financial advice. The model is a small
        open-source language model and can make mistakes, so check any figure against the data
        pages.
      </p>
    </div>
  );
}

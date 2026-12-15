// app/api/ai-analyst/route.ts
// POST { question: string, symbol?: string }
// Uses Cloudflare Workers AI through the "AI" binding (free daily allocation, no API key).
// If a symbol is given, it fetches daily candles from Twelve Data and gives the model
// computed facts to explain, so the answer is grounded in data and not in guesses.

import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";

// Tried in order. If the first fails (model retired, busy, etc.) the next one is used.
// Both are on the free-allowed list in Cloudflare's pricing page (checked Dec 2026).
const MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/meta/llama-3.2-3b-instruct"];

// Different models return different shapes. Handle all the common ones.
function extractAnswer(out: any): string {
  const raw =
    out?.response ??
    out?.result?.response ??
    out?.choices?.[0]?.message?.content ??
    out?.choices?.[0]?.text ??
    "";
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  // Strip any visible reasoning block some models emit.
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}
const MAX_QUESTION = 500;

const SYSTEM = `You are the AI Analyst inside VANTAGE, an educational trading research tool.
Rules:
- Use ONLY the DATA block when you state numbers or market conditions. If a number is not in the DATA block, do not invent it.
- If there is no DATA block, answer the concept question in general terms and say you have no live data for it.
- Explain what the indicators suggest, what would confirm or invalidate the view, and the main risks.
- Never predict prices, never promise results, never tell the user to buy or sell. Describe conditions, not instructions.
- Be concise: under 220 words. Plain sentences, short bullets allowed.
- End with one line reminding the user this is educational analysis and not financial advice.`;

type Candle = { close: number; high: number; low: number };

const sma = (v: number[], n: number) =>
  v.length >= n ? v.slice(-n).reduce((a, b) => a + b, 0) / n : null;

function rsi(closes: number[], n = 14): number | null {
  if (closes.length <= n) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

async function buildFacts(symbol: string): Promise<{ facts?: string; error?: string }> {
  const key = process.env.TWELVEDATA_API_KEY;
  if (!key) return { error: "Market data is not configured." };
  try {
    const url =
      `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}` +
      `&interval=1day&outputsize=120&apikey=${key}`;
    const res = await fetch(url);
    const json = await res.json();
    if (json?.status === "error" || !Array.isArray(json?.values)) {
      return { error: json?.message ?? `No data found for ${symbol}.` };
    }
    const candles: Candle[] = [...json.values].reverse().map((c: any) => ({
      close: Number(c.close),
      high: Number(c.high),
      low: Number(c.low),
    }));
    if (candles.length < 30) return { error: `Not enough history for ${symbol}.` };

    const closes = candles.map((c) => c.close);
    const last = closes[closes.length - 1];
    const prev = closes[closes.length - 2];
    const s20 = sma(closes, 20);
    const s50 = sma(closes, 50);
    const r = rsi(closes, 14);
    const last20 = candles.slice(-20);
    const hi20 = Math.max(...last20.map((c) => c.high));
    const lo20 = Math.min(...last20.map((c) => c.low));
    const f = (n: number | null, d = 2) => (n === null ? "not available" : n.toFixed(d));

    return {
      facts: [
        `Symbol: ${json.meta?.symbol ?? symbol} (daily candles, ${candles.length} bars)`,
        `Last close: ${f(last)}`,
        `Change vs previous close: ${f(((last - prev) / prev) * 100)}%`,
        `SMA 20: ${f(s20)}`,
        `SMA 50: ${f(s50)}`,
        `Price vs SMA 20: ${s20 === null ? "not available" : last > s20 ? "above" : "below"}`,
        `Price vs SMA 50: ${s50 === null ? "not available" : last > s50 ? "above" : "below"}`,
        `RSI 14: ${f(r, 1)}`,
        `20-day high: ${f(hi20)}`,
        `20-day low: ${f(lo20)}`,
      ].join("\n"),
    };
  } catch {
    return { error: "Could not reach the market data provider." };
  }
}

export async function POST(req: Request) {
  let body: { question?: string; symbol?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const question = (body.question ?? "").trim().slice(0, MAX_QUESTION);
  if (!question) return Response.json({ error: "Enter a question." }, { status: 400 });

  const symbol = (body.symbol ?? "").trim().toUpperCase();
  if (symbol && !/^[A-Z0-9.\-/]{1,12}$/.test(symbol)) {
    return Response.json({ error: "That symbol format is not valid." }, { status: 400 });
  }

  let facts: string | undefined;
  let note: string | undefined;
  if (symbol) {
    const r = await buildFacts(symbol);
    facts = r.facts;
    note = r.error;
  }

  const user = facts
    ? `DATA:\n${facts}\n\nQUESTION: ${question}`
    : `No DATA block available.${note ? ` (${note})` : ""}\n\nQUESTION: ${question}`;

  try {
    const { env } = getCloudflareContext();
    const ai = (env as any).AI;
    if (!ai) {
      return Response.json(
        { error: 'The "AI" binding is missing. Add it to wrangler.jsonc and redeploy.' },
        { status: 500 }
      );
    }
    let answer = "";
    let lastError = "";
    for (const model of MODELS) {
      try {
        const out = await ai.run(model, {
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: user },
          ],
          max_tokens: 450,
          temperature: 0.3,
        });
        answer = extractAnswer(out);
        if (answer) break;
        lastError = `${model} returned an empty answer`;
      } catch (err: any) {
        lastError = `${model}: ${String(err?.message ?? err)}`;
        // A quota error will hit every model, so stop trying.
        if (/limit|quota|neuron|429|capacity/i.test(lastError)) throw err;
      }
    }
    if (!answer) throw new Error(lastError || "No model returned an answer.");
    return Response.json({ answer, symbol: symbol || null, usedData: Boolean(facts), note: note ?? null });
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    console.error("AI analyst error:", msg);
    const limit = /limit|quota|neuron|429|capacity/i.test(msg);
    return Response.json(
      {
        error: limit
          ? "The free daily AI allowance is used up. It resets at 00:00 UTC."
          : `The AI request failed: ${msg.slice(0, 300)}`,
      },
      { status: limit ? 429 : 502 }
    );
  }
}

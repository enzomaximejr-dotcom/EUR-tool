export const dynamic = "force-dynamic";

async function getJson(url: string, headers?: Record<string, string>): Promise<any> {
  try {
    const res = await fetch(url, { headers, next: { revalidate: 300 } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export default async function SentimentPage() {
  const key = process.env.COINGECKO_API_KEY;
  const [fng, coins] = await Promise.all([
    getJson("https://api.alternative.me/fng/?limit=8"),
    getJson(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1",
      key ? { "x-cg-demo-api-key": key } : undefined,
    ),
  ]);

  const history: any[] = fng?.data ?? [];
  const today = history[0];
  const moves: number[] = Array.isArray(coins)
    ? coins.map((c: any) => c.price_change_percentage_24h).filter((n: any) => typeof n === "number")
    : [];
  const up = moves.filter((m) => m > 0).length;
  const breadth = moves.length ? Math.round((up / moves.length) * 100) : null;
  const card = "rounded-lg border border-neutral-800 p-4";

  return (
    <main className="space-y-4 p-4">
      <h1 className="text-xl font-bold">Market Sentiment (Crypto)</h1>

      <section className={card}>
        <h2 className="text-sm text-neutral-400">Fear &amp; Greed Index</h2>
        {today ? (
          <>
            <p className="text-4xl font-bold">{today.value}<span className="text-base text-neutral-500"> / 100</span></p>
            <p>{today.value_classification}</p>
            <div className="mt-2 h-2 rounded bg-neutral-800">
              <div className="h-2 rounded bg-green-400" style={{ width: `${today.value}%` }} />
            </div>
            {history[7] && <p className="mt-2 text-sm text-neutral-500">7 days ago: {history[7].value} ({history[7].value_classification})</p>}
            <p className="mt-1 text-xs text-neutral-600">Source: alternative.me</p>
          </>
        ) : <p>Data unavailable right now.</p>}
      </section>

      <section className={card}>
        <h2 className="text-sm text-neutral-400">Breadth: top 100 coins, last 24h</h2>
        {breadth !== null ? (
          <>
            <p className="text-4xl font-bold">{breadth}%</p>
            <p>{up} rising, {moves.length - up} flat or falling</p>
            <p className="text-xs text-neutral-600">Source: CoinGecko</p>
          </>
        ) : <p>Data unavailable right now.</p>}
      </section>
    </main>
  );
}

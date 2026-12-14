export type CryptoAsset = {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  change24h: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  marketCap: number | null;
  updatedAt: string | null;
};

export type CryptoResult =
  | { ok: true; assets: CryptoAsset[]; fetchedAt: string; source: string }
  | { ok: false; reason: "not_configured" | "request_failed"; message: string };

const BASE = "https://api.coingecko.com/api/v3";
const TTL_MS = 60000;

// Best-effort cache, per server instance only. A shared cache comes later.
let cache: { at: number; assets: CryptoAsset[] } | null = null;

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

export async function getTopCrypto(limit: number): Promise<CryptoResult> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return { ok: false, reason: "not_configured", message: "COINGECKO_API_KEY is not set." };
  }

  if (cache && Date.now() - cache.at < TTL_MS) {
    return {
      ok: true,
      assets: cache.assets,
      fetchedAt: new Date(cache.at).toISOString(),
      source: "CoinGecko Demo API (cached up to 60 seconds)",
    };
  }

  try {
    const url =
      BASE +
      "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=" +
      limit +
      "&page=1&sparkline=false&price_change_percentage=24h";

    const res = await fetch(url, {
      headers: { "x-cg-demo-api-key": key, accept: "application/json" },
      cache: "no-store",
    });

    if (!res.ok) {
      return { ok: false, reason: "request_failed", message: "CoinGecko responded with HTTP " + res.status + "." };
    }

    const body: unknown = await res.json();
    if (!Array.isArray(body)) {
      return { ok: false, reason: "request_failed", message: "CoinGecko returned an unexpected response format." };
    }

    const assets: CryptoAsset[] = [];
    for (const row of body) {
      if (typeof row !== "object" || row === null) continue;
      const r = row as Record<string, unknown>;
      const id = str(r.id);
      const symbol = str(r.symbol);
      const name = str(r.name);
      if (!id || !symbol || !name) continue;
      assets.push({
        id,
        symbol,
        name,
        price: num(r.current_price),
        change24h: num(r.price_change_percentage_24h),
        high24h: num(r.high_24h),
        low24h: num(r.low_24h),
        volume24h: num(r.total_volume),
        marketCap: num(r.market_cap),
        updatedAt: str(r.last_updated),
      });
    }

    if (assets.length === 0) {
      return { ok: false, reason: "request_failed", message: "CoinGecko returned no valid assets." };
    }

    cache = { at: Date.now(), assets };
    return {
      ok: true,
      assets,
      fetchedAt: new Date().toISOString(),
      source: "CoinGecko Demo API",
    };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach CoinGecko." };
  }
}

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export type OhlcResult =
  | { ok: true; candles: Candle[]; fetchedAt: string; source: string }
  | { ok: false; reason: "not_configured" | "invalid_input" | "request_failed"; message: string };

const ALLOWED_DAYS = ["1", "2", "7", "14", "30", "90", "180", "365"];
const OHLC_TTL_MS = 300000;

// Best-effort cache, per server instance only.
const ohlcCache = new Map<string, { at: number; candles: Candle[] }>();

export async function getOhlc(coinId: string, days: string): Promise<OhlcResult> {
  if (!/^[a-z0-9-]{1,100}$/.test(coinId)) {
    return { ok: false, reason: "invalid_input", message: "Invalid coin id." };
  }
  if (ALLOWED_DAYS.indexOf(days) === -1) {
    return { ok: false, reason: "invalid_input", message: "Unsupported range." };
  }

  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    return { ok: false, reason: "not_configured", message: "COINGECKO_API_KEY is not set." };
  }

  const cacheKey = coinId + ":" + days;
  const hit = ohlcCache.get(cacheKey);
  if (hit && Date.now() - hit.at < OHLC_TTL_MS) {
    return {
      ok: true,
      candles: hit.candles,
      fetchedAt: new Date(hit.at).toISOString(),
      source: "CoinGecko Demo API (cached up to 5 minutes)",
    };
  }

  try {
    const url = BASE + "/coins/" + coinId + "/ohlc?vs_currency=usd&days=" + days;
    const res = await fetch(url, {
      headers: { "x-cg-demo-api-key": key, accept: "application/json" },
      cache: "no-store",
    });

    if (res.status === 404) {
      return { ok: false, reason: "request_failed", message: "CoinGecko does not have this coin." };
    }
    if (!res.ok) {
      return { ok: false, reason: "request_failed", message: "CoinGecko responded with HTTP " + res.status + "." };
    }

    const body: unknown = await res.json();
    if (!Array.isArray(body)) {
      return { ok: false, reason: "request_failed", message: "CoinGecko returned an unexpected response format." };
    }

    const candles: Candle[] = [];
    for (const row of body) {
      if (!Array.isArray(row) || row.length < 5) continue;
      const cells = row as unknown[];
      const time = num(cells[0]);
      const open = num(cells[1]);
      const high = num(cells[2]);
      const low = num(cells[3]);
      const close = num(cells[4]);
      if (time === null || open === null || high === null || low === null || close === null) continue;
      candles.push({ time, open, high, low, close });
    }
    candles.sort((a, b) => a.time - b.time);

    if (candles.length === 0) {
      return { ok: false, reason: "request_failed", message: "CoinGecko returned no valid candles." };
    }

    if (ohlcCache.size > 50) ohlcCache.clear();
    ohlcCache.set(cacheKey, { at: Date.now(), candles });

    return {
      ok: true,
      candles,
      fetchedAt: new Date().toISOString(),
      source: "CoinGecko Demo API",
    };
  } catch {
    return { ok: false, reason: "request_failed", message: "Could not reach CoinGecko." };
  }
}

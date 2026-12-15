// lib/access.ts
// Shared helpers for the VANTAGE access gate. Uses only Web Crypto and fetch,
// so it runs in both middleware and route handlers on Cloudflare Workers.
//
// Secrets this file reads (set in Cloudflare -> Settings -> Variables and Secrets):
//   SESSION_SECRET              long random string, signs login cookies
//   SUPABASE_URL                your Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY   server-only key. Never expose it to the browser.

export const COOKIE = "vantage_session";
export const SESSION_SECONDS = 7 * 24 * 60 * 60; // a login lasts 7 days

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I, easy to read out loud
const enc = new TextEncoder();
const subtle: any = crypto.subtle; // typed loosely on purpose, avoids lib typing differences

export type Session = { email: string; role: "admin" | "user"; exp: number };

/* ---------- small utilities ---------- */

export const normEmail = (e: string) => e.trim().toLowerCase();

// No spaces, commas, quotes or brackets: also keeps the value safe inside a database filter.
export const isEmail = (e: string) =>
  e.length <= 254 && /^[^\s@,()"'<>]+@[^\s@,()"'<>]+\.[^\s@,()"'<>]+$/.test(e);

export const normCode = (c: string) => c.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

function b64url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(str: string): Uint8Array {
  const pad = str.length % 4 ? "=".repeat(4 - (str.length % 4)) : "";
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

// Compares two strings without leaking where they differ.
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/* ---------- signing ---------- */

export const sessionSecretOk = () => (process.env.SESSION_SECRET ?? "").length >= 24;

async function hmacKey(usage: string[]) {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 24) throw new Error("SESSION_SECRET is missing or shorter than 24 characters");
  return subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usage);
}

export async function signSession(s: Session): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(s)));
  const sig = await subtle.sign("HMAC", await hmacKey(["sign"]), enc.encode(payload));
  return `${payload}.${b64url(new Uint8Array(sig))}`;
}

// Returns the session if the cookie is genuine and not expired, otherwise null.
export async function verifySession(token?: string): Promise<Session | null> {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  try {
    const ok = await subtle.verify("HMAC", await hmacKey(["verify"]), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const s = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as Session;
    if (!s?.email || !s.exp || s.exp < Date.now() / 1000) return null;
    return s;
  } catch {
    return null;
  }
}

/* ---------- access codes ---------- */

// 12 characters from a 32-character alphabet = 60 bits. Shown to the admin once.
export function generateCode(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const c = Array.from(bytes, (b) => CODE_ALPHABET[b % 32]);
  return [c.slice(0, 4), c.slice(4, 8), c.slice(8, 12)].map((p) => p.join("")).join("-");
}

// Only this hash is stored. It is keyed with SESSION_SECRET, so a copy of the table alone is not enough to guess codes.
export async function hashCode(email: string, code: string): Promise<string> {
  const sig = await subtle.sign("HMAC", await hmacKey(["sign"]), enc.encode(`code:${normEmail(email)}:${normCode(code)}`));
  return hex(new Uint8Array(sig));
}

/* ---------- Supabase (REST, server side only) ---------- */

// For error messages only: which Supabase address the server is actually using (no secrets).
export function supabaseHostInfo(): string {
  const fromVar = process.env.SUPABASE_URL;
  const fromPublic = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const used = fromVar ?? fromPublic ?? "";
  const source = fromVar ? "SUPABASE_URL" : fromPublic ? "NEXT_PUBLIC_SUPABASE_URL" : "none";
  return `${source} = "${used}"`;
}

export async function sbFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) throw new Error("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set");
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      // Legacy keys are JWTs (start with "eyJ") and go in Authorization too.
      // Newer sb_secret_ keys are not JWTs and must be sent in apikey only.
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
      ...((init.headers as Record<string, string>) ?? {}),
    },
  });
}

/* ---------- ejection check (used by middleware) ---------- */

// Looked up in the database, but remembered for 30 seconds per server instance so pages stay fast.
// That means a blocked or removed person is locked out within about 30 seconds.
const TTL_MS = 30_000;
const cache = new Map<string, { active: boolean; at: number }>();

export async function isStillAllowed(email: string): Promise<boolean> {
  const hit = cache.get(email);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.active;
  try {
    const res = await sbFetch(`access_users?email=eq.${encodeURIComponent(email)}&select=status`);
    if (!res.ok) return hit ? hit.active : false;
    const rows = (await res.json()) as { status: string }[];
    const active = rows[0]?.status === "active";
    cache.set(email, { active, at: Date.now() });
    return active;
  } catch {
    return hit ? hit.active : false; // database unreachable: keep the last known answer, otherwise deny
  }
}

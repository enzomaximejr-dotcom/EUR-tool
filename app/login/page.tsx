"use client";

// app/login/page.tsx

import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Sign in failed.");
        setLoading(false);
        return;
      }
      // Only follow a path on this site, never an outside address.
      const next = new URLSearchParams(window.location.search).get("next") ?? "";
      const safe = next.startsWith("/") && !next.startsWith("//") ? next : "";
      window.location.href = safe || (json.role === "admin" ? "/admin" : "/");
    } catch {
      setError("Could not reach the server.");
      setLoading(false);
    }
  }

  return (
    // Full-screen layer so the normal sidebar does not show on the sign-in screen.
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950 p-4 text-neutral-100">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded border border-white/10 p-6">
        <div>
          <h1 className="text-2xl font-semibold">VANTAGE</h1>
          <p className="mt-1 text-sm opacity-70">
            Private access. Sign in with your email and the access code you were given.
          </p>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="code" className="text-sm font-medium">
            Access code
          </label>
          <input
            id="code"
            type="password"
            autoComplete="current-password"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXX-XXXX-XXXX"
            className="rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign in"}
        </button>

        <p className="text-xs opacity-60">
          No code? Ask the person who runs this site. Codes are personal, so do not share yours.
        </p>
      </form>
    </div>
  );
}

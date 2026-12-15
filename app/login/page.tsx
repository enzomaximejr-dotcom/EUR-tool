"use client";

// app/login/page.tsx

import { useState } from "react";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "request">("login");

  // sign in
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // request access
  const [reqEmail, setReqEmail] = useState("");
  const [reqMessage, setReqMessage] = useState("");
  const [website, setWebsite] = useState(""); // hidden trap field for bots
  const [reqLoading, setReqLoading] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqDone, setReqDone] = useState(false);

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

  async function sendRequest(e: React.FormEvent) {
    e.preventDefault();
    if (reqLoading) return;
    setReqLoading(true);
    setReqError(null);
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: reqEmail, message: reqMessage, website }),
      });
      const json = await res.json();
      if (!res.ok) setReqError(json.error ?? "Could not send the request.");
      else setReqDone(true);
    } catch {
      setReqError("Could not reach the server.");
    } finally {
      setReqLoading(false);
    }
  }

  const input = "rounded border border-white/10 bg-transparent px-3 py-2 text-sm";
  const primary =
    "w-full rounded bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20 disabled:opacity-50";

  return (
    // Full-screen layer so the normal sidebar does not show on the sign-in screen.
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-neutral-950 p-4 text-neutral-100">
      <div className="w-full max-w-sm space-y-4 rounded border border-white/10 p-6">
        <div>
          <h1 className="text-2xl font-semibold">VANTAGE</h1>
          <p className="mt-1 text-sm opacity-70">
            {mode === "login"
              ? "Private access. Sign in with your email and the access code you were given."
              : "Ask for access. The owner reviews each request and sends you a code if approved."}
          </p>
        </div>

        {mode === "login" ? (
          <form onSubmit={submit} className="space-y-4">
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
                className={input}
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
                className={input}
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-500">
                {error}
              </p>
            )}

            <button type="submit" disabled={loading} className={primary}>
              {loading ? "Signing in..." : "Sign in"}
            </button>

            <p className="text-xs opacity-60">
              No code?{" "}
              <button
                type="button"
                onClick={() => setMode("request")}
                className="underline hover:opacity-100"
              >
                Request access
              </button>
              . Codes are personal, so do not share yours.
            </p>
          </form>
        ) : reqDone ? (
          <div className="space-y-4" aria-live="polite">
            <p className="text-sm">
              Request sent. If you are approved, the owner will send you an access code. Check back
              with them rather than sending it again.
            </p>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setReqDone(false);
                setReqEmail("");
                setReqMessage("");
              }}
              className={primary}
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <form onSubmit={sendRequest} className="space-y-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="req-email" className="text-sm font-medium">
                Your email
              </label>
              <input
                id="req-email"
                type="email"
                required
                value={reqEmail}
                onChange={(e) => setReqEmail(e.target.value)}
                className={input}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="req-message" className="text-sm font-medium">
                Who are you? (optional)
              </label>
              <textarea
                id="req-message"
                rows={3}
                maxLength={300}
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                placeholder="Your name and why you want access"
                className={input}
              />
            </div>

            {/* Real people never see or fill this. Bots often do. */}
            <div aria-hidden="true" style={{ position: "absolute", left: "-9999px" }}>
              <label htmlFor="website">Website</label>
              <input
                id="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            {reqError && (
              <p role="alert" className="text-sm text-red-500">
                {reqError}
              </p>
            )}

            <button type="submit" disabled={reqLoading} className={primary}>
              {reqLoading ? "Sending..." : "Send request"}
            </button>

            <p className="text-xs opacity-60">
              Already have a code?{" "}
              <button type="button" onClick={() => setMode("login")} className="underline hover:opacity-100">
                Sign in
              </button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

"use client";

// app/admin/page.tsx
// Admin only (the middleware blocks everyone else). Shows who is in, and lets you
// add people, block or unblock them, give them a new code, or remove them.

import { useCallback, useEffect, useState } from "react";

type User = {
  email: string;
  status: "active" | "blocked";
  note: string | null;
  created_at: string;
  last_login_at: string | null;
  login_count: number;
};

type Req = { email: string; message: string | null; requested_at: string };

const when = (d: string | null) =>
  d
    ? new Date(d).toLocaleString("en-GB", {
        timeZone: "Africa/Kigali",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "Never";

export default function AdminPage() {
  const [users, setUsers] = useState<User[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ email: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [requests, setRequests] = useState<Req[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users");
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? "Could not load the list.");
      return;
    }
    setError(null);
    setUsers(json.users as User[]);

    // Requests are loaded separately, so a missing requests table never hides the main list.
    try {
      const r = await fetch("/api/admin/requests");
      const rj = await r.json();
      if (r.ok) setRequests(rj.requests as Req[]);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function call(init: RequestInit, url = "/api/admin/users") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Something went wrong.");
        return null;
      }
      return json;
    } catch {
      setError("Could not reach the server.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const json = await call({ method: "POST", body: JSON.stringify({ email, note }) });
    if (json?.code) {
      setIssued({ email: json.email, code: json.code });
      setEmail("");
      setNote("");
      load();
    }
  }

  async function setStatus(u: User, action: "block" | "unblock") {
    if (action === "block" && !confirm(`Block ${u.email}? They are locked out within about 30 seconds.`)) return;
    if (await call({ method: "PATCH", body: JSON.stringify({ email: u.email, action }) })) load();
  }

  async function resetCode(u: User) {
    if (!confirm(`Give ${u.email} a new code? Their old code stops working.`)) return;
    const json = await call({ method: "PATCH", body: JSON.stringify({ email: u.email, action: "reset" }) });
    if (json?.code) setIssued({ email: json.email, code: json.code });
  }

  async function remove(u: User) {
    if (!confirm(`Remove ${u.email} from the list for good?`)) return;
    if (await call({ method: "DELETE" }, `/api/admin/users?email=${encodeURIComponent(u.email)}`)) load();
  }

  async function approve(r: Req) {
    const json = await call(
      { method: "POST", body: JSON.stringify({ email: r.email, action: "approve" }) },
      "/api/admin/requests"
    );
    if (json?.code) {
      setIssued({ email: json.email, code: json.code });
      load();
    }
  }

  async function dismiss(r: Req) {
    if (!confirm(`Dismiss the request from ${r.email}?`)) return;
    if (await call({ method: "DELETE" }, `/api/admin/requests?email=${encodeURIComponent(r.email)}`)) load();
  }

  async function copyCode() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the code is on screen, so it can be copied by hand */
    }
  }

  function exportCsv() {
    if (!users) return;
    const q = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["email", "status", "note", "created_at", "last_login_at", "login_count"],
      ...users.map((u) => [u.email, u.status, u.note, u.created_at, u.last_login_at, u.login_count]),
    ];
    const blob = new Blob([rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "vantage-access-list.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const active = users?.filter((u) => u.status === "active").length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Access control</h1>
          <p className="mt-1 max-w-3xl text-sm opacity-70">
            Only the people listed here can open VANTAGE, and only with the access code you gave
            them. Blocking or removing someone locks them out within about 30 seconds.
          </p>
        </div>
        <button onClick={logout} className="rounded border border-white/10 px-3 py-1 text-sm hover:bg-white/5">
          Sign out
        </button>
      </div>

      <form onSubmit={add} className="flex max-w-3xl flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="new-email" className="text-sm font-medium">
            Email to allow
          </label>
          <input
            id="new-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="w-64 rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="new-note" className="text-sm font-medium">
            Note (optional)
          </label>
          <input
            id="new-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder="Who is this?"
            className="w-56 rounded border border-white/10 bg-transparent px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !email.trim()}
          className="rounded bg-white/10 px-4 py-2 text-sm font-medium hover:bg-white/20 disabled:opacity-50"
        >
          Add and create code
        </button>
      </form>

      {issued && (
        <section className="max-w-3xl rounded border border-yellow-500/40 p-4" aria-live="polite">
          <p className="text-sm">
            Access code for <strong>{issued.email}</strong>. This is the only time it is shown, so
            send it to them now (message or in person).
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <code className="rounded bg-white/10 px-3 py-2 text-lg tracking-widest">{issued.code}</code>
            <button onClick={copyCode} className="rounded border border-white/10 px-3 py-1 text-sm hover:bg-white/5">
              {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={() => setIssued(null)} className="text-sm underline opacity-70">
              Done
            </button>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {requests.length > 0 && (
        <section className="max-w-3xl rounded border border-white/10 p-4">
          <h2 className="text-lg font-medium">
            Access requests <span className="text-sm opacity-60">({requests.length} waiting)</span>
          </h2>
          <ul className="mt-3 space-y-3">
            {requests.map((r) => (
              <li key={r.email} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-medium">{r.email}</span>
                  <span className="ml-2 text-xs opacity-60">{when(r.requested_at)}</span>
                  {r.message && <p className="mt-1 opacity-80">{r.message}</p>}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => approve(r)}
                    disabled={busy}
                    className="rounded bg-white/10 px-3 py-1 hover:bg-white/20 disabled:opacity-50"
                  >
                    Approve and create code
                  </button>
                  <button
                    onClick={() => dismiss(r)}
                    disabled={busy}
                    className="rounded border border-white/10 px-3 py-1 hover:bg-white/5 disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">
            People with access {users && <span className="text-sm opacity-60">({active} active of {users.length})</span>}
          </h2>
          <button
            onClick={exportCsv}
            disabled={!users?.length}
            className="rounded border border-white/10 px-3 py-1 text-sm hover:bg-white/5 disabled:opacity-50"
          >
            Download list (CSV)
          </button>
        </div>

        {users === null && !error && <p className="text-sm opacity-60">Loading...</p>}
        {users && users.length === 0 && <p className="text-sm opacity-60">Nobody has been added yet.</p>}

        {users && users.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 opacity-70">
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Note</th>
                  <th className="py-2 pr-4 font-medium">Last sign-in (Kigali)</th>
                  <th className="py-2 pr-4 font-medium">Sign-ins</th>
                  <th className="py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.email} className="border-b border-white/5">
                    <td className="py-2 pr-4 font-medium">{u.email}</td>
                    <td className={`py-2 pr-4 ${u.status === "active" ? "text-green-500" : "text-red-500"}`}>
                      {u.status === "active" ? "Active" : "Blocked"}
                    </td>
                    <td className="py-2 pr-4 opacity-80">{u.note ?? "—"}</td>
                    <td className="py-2 pr-4">{when(u.last_login_at)}</td>
                    <td className="py-2 pr-4">{u.login_count}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-2">
                        {u.status === "active" ? (
                          <button
                            onClick={() => setStatus(u, "block")}
                            disabled={busy}
                            className="rounded border border-white/10 px-2 py-1 hover:bg-white/5"
                          >
                            Block
                          </button>
                        ) : (
                          <button
                            onClick={() => setStatus(u, "unblock")}
                            disabled={busy}
                            className="rounded border border-white/10 px-2 py-1 hover:bg-white/5"
                          >
                            Unblock
                          </button>
                        )}
                        <button
                          onClick={() => resetCode(u)}
                          disabled={busy}
                          className="rounded border border-white/10 px-2 py-1 hover:bg-white/5"
                        >
                          New code
                        </button>
                        <button
                          onClick={() => remove(u)}
                          disabled={busy}
                          className="rounded border border-red-500/40 px-2 py-1 text-red-500 hover:bg-red-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-xs opacity-60">
        Access codes are stored only as a hash, so nobody (including you) can read them back. Use
        New code if someone loses theirs.
      </p>
    </div>
  );
}

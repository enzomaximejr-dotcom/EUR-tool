"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Panel from "./Panel";
import { getBrowserClient } from "../lib/supabase-browser";

type Item = { id: string; symbol: string };
type WList = { id: string; name: string; created_at: string; watchlist_items: Item[] };

const SYMBOL_RE = /^[A-Za-z0-9/._:-]{1,24}$/;
const inputCls = "mt-1 block w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200";

export default function WatchlistsView({ supabaseUrl, supabaseAnonKey }: { supabaseUrl: string; supabaseAnonKey: string }) {
  const supabase = useMemo(() => getBrowserClient(supabaseUrl, supabaseAnonKey), [supabaseUrl, supabaseAnonKey]);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  // auth form
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // data
  const [lists, setLists] = useState<WList[]>([]);
  const [newName, setNewName] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("watchlists")
      .select("id, name, created_at, watchlist_items(id, symbol)")
      .order("created_at", { ascending: true });
    if (error) { setErr(error.message); return; }
    setErr(null);
    setLists((data ?? []) as WList[]);
  }, [supabase]);

  useEffect(() => {
    if (session) void load(); else setLists([]);
  }, [session, load]);

  async function submitAuth() {
    setBusy(true); setAuthErr(null); setAuthMsg(null);
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + "/watchlists" } });
      if (error) setAuthErr(error.message);
      else if (!data.session) setAuthMsg("Account created. Check your email and click the confirmation link, then sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setAuthErr(error.message);
    }
    setBusy(false);
  }

  async function addList() {
    const name = newName.trim();
    if (name.length < 1 || name.length > 60) { setErr("Name must be 1 to 60 characters."); return; }
    const { error } = await supabase.from("watchlists").insert({ name });
    if (error) setErr(error.message); else { setNewName(""); await load(); }
  }
  async function deleteList(id: string) {
    const { error } = await supabase.from("watchlists").delete().eq("id", id);
    if (error) setErr(error.message); else await load();
  }
  async function addSymbol(listId: string) {
    const symbol = (drafts[listId] ?? "").trim().toUpperCase();
    if (!SYMBOL_RE.test(symbol)) { setErr("Enter a symbol such as EUR/USD, BTC/USD or AAPL."); return; }
    const { error } = await supabase.from("watchlist_items").insert({ watchlist_id: listId, symbol });
    if (error) setErr(error.code === "23505" ? symbol + " is already in this list." : error.message);
    else { setDrafts((d) => ({ ...d, [listId]: "" })); await load(); }
  }
  async function removeSymbol(id: string) {
    const { error } = await supabase.from("watchlist_items").delete().eq("id", id);
    if (error) setErr(error.message); else await load();
  }
  async function copy(list: WList) {
    try {
      await navigator.clipboard.writeText(list.watchlist_items.map((i) => i.symbol).join(", "));
      setCopied(list.id); setTimeout(() => setCopied(null), 2000);
    } catch { setErr("Could not copy. Select the symbols manually."); }
  }

  if (!ready) return <p className="text-sm text-neutral-500">Loading...</p>;

  if (!session) {
    return (
      <Panel title={mode === "signin" ? "Sign in" : "Create account"}>
        <div className="grid max-w-sm gap-3">
          <label className="text-xs text-neutral-400">Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputCls} />
          </label>
          <label className="text-xs text-neutral-400">Password (at least 8 characters)
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} className={inputCls} />
          </label>
          <button onClick={submitAuth} disabled={busy || email.trim() === "" || password.length < 8}
            className="rounded bg-green-600 px-4 py-1.5 text-sm font-bold text-white hover:bg-green-500 disabled:opacity-50">
            {busy ? "Please wait..." : mode === "signin" ? "SIGN IN" : "CREATE ACCOUNT"}
          </button>
          <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setAuthErr(null); setAuthMsg(null); }} className="text-left text-xs text-neutral-400 underline hover:text-green-400">
            {mode === "signin" ? "No account yet? Create one" : "Already have an account? Sign in"}
          </button>
          {authErr ? <p className="text-sm text-red-400">{authErr}</p> : null}
          {authMsg ? <p className="text-sm text-green-400">{authMsg}</p> : null}
        </div>
        <p className="mt-3 text-xs text-neutral-600">Your watchlists are private to your account. Never reuse an important password here.</p>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Account">
        <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-300">
          <span>Signed in as {session.user.email}</span>
          <button onClick={() => void supabase.auth.signOut()} className="rounded bg-neutral-800 px-3 py-1 text-xs text-neutral-300 hover:text-white">SIGN OUT</button>
        </div>
      </Panel>

      <Panel title="New watchlist">
        <div className="flex flex-wrap gap-2">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} placeholder="Name, e.g. Forex majors"
            className="w-64 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200" />
          <button onClick={addList} className="rounded bg-green-600 px-4 py-1 text-sm font-bold text-white hover:bg-green-500">CREATE</button>
        </div>
      </Panel>

      {err ? <p className="text-sm text-amber-400">{err}</p> : null}

      {lists.length === 0 ? <p className="text-sm text-neutral-500">No watchlists yet. Create your first one above.</p> : null}
      {lists.map((l) => (
        <Panel key={l.id} title={l.name + " (" + l.watchlist_items.length + ")"}>
          <div className="flex flex-wrap gap-2">
            {l.watchlist_items.length === 0 ? <span className="text-sm text-neutral-600">Empty.</span> : null}
            {l.watchlist_items.map((i) => (
              <span key={i.id} className="flex items-center gap-2 rounded bg-neutral-900 px-2 py-1 text-sm text-neutral-200">
                {i.symbol}
                <button onClick={() => removeSymbol(i.id)} aria-label={"Remove " + i.symbol} className="text-neutral-500 hover:text-red-400">×</button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input value={drafts[l.id] ?? ""} onChange={(e) => setDrafts((d) => ({ ...d, [l.id]: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter") void addSymbol(l.id); }}
              placeholder="Add symbol, e.g. EUR/USD" className="w-56 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-neutral-200" />
            <button onClick={() => addSymbol(l.id)} className="rounded bg-neutral-800 px-3 py-1 text-xs text-neutral-200 hover:text-white">ADD</button>
            <button onClick={() => copy(l)} disabled={l.watchlist_items.length === 0} className="rounded bg-neutral-800 px-3 py-1 text-xs text-neutral-200 hover:text-white disabled:opacity-40">{copied === l.id ? "COPIED" : "COPY SYMBOLS"}</button>
            <button onClick={() => deleteList(l.id)} className="ml-auto rounded bg-neutral-800 px-3 py-1 text-xs text-red-400 hover:text-red-300">DELETE LIST</button>
          </div>
        </Panel>
      ))}
      <p className="text-xs text-neutral-600">Tip: use COPY SYMBOLS, then paste into the Trend Scanner or Market Opportunities symbol box. Symbols are not validated against a market until you analyse them.</p>
    </div>
  );
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// One browser client per URL+key. The URL and anon (publishable) key are public by design;
// Row Level Security in the database is what protects each user's data.
const clients = new Map<string, SupabaseClient>();

export function getBrowserClient(url: string, anonKey: string): SupabaseClient {
  const k = url + "|" + anonKey;
  let c = clients.get(k);
  if (!c) {
    c = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    clients.set(k, c);
  }
  return c;
}

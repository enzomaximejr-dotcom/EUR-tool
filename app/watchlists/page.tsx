import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import WatchlistsView from "../../components/WatchlistsView";

export const dynamic = "force-dynamic";

export default function WatchlistsPage() {
  // Read at request time on the server and passed down. The anon key is public by design (Row Level Security protects the data).
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Watchlists</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">Save the markets you follow in private lists tied to your account.</p>
      </div>
      {url && anon ? (
        <WatchlistsView supabaseUrl={url} supabaseAnonKey={anon} />
      ) : (
        <Panel title="Accounts not connected">
          <NotConnected what="Accounts" />
                   <p className="mt-2 text-xs text-neutral-500">Missing: {!url ? "SUPABASE_URL " : ""}{!anon ? "SUPABASE_ANON_KEY" : ""}. Add it as a Secret to your Cloudflare Worker, then redeploy.</p>
        </Panel>
      )}
    </div>
  );
}

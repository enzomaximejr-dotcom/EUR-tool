import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import CalendarView from "../../components/CalendarView";
import { getEconomicCalendar } from "../../lib/providers/fmp-calendar";

export const dynamic = "force-dynamic";

export default async function EconomicCalendarPage() {
  const result = await getEconomicCalendar(1, 7);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Economic Calendar</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Upcoming and recent economic releases with forecast, previous and actual values. Times convert to your chosen timezone (default Africa/Kigali).
        </p>
      </div>

      {result.ok ? (
        <CalendarView events={result.events} fetchedAt={result.fetchedAt} source={result.source} />
      ) : (
        <Panel title="Calendar unavailable">
          {result.reason === "not_configured" ? (
            <div className="space-y-2 text-sm text-neutral-400">
              <NotConnected what="Economic calendar" />
              <p className="text-xs text-neutral-500">Add a secret named FMP_API_KEY to your Cloudflare Worker, then redeploy.</p>
            </div>
          ) : (
            <div className="space-y-2 text-sm text-neutral-400">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
                <span>{result.message}</span>
              </div>
              {result.reason === "plan" ? (
                <p className="text-xs text-neutral-500">This provider's plan does not include the calendar. No events are shown rather than invented ones.</p>
              ) : (
                <p className="text-xs text-neutral-600">No events are shown rather than showing old or invented ones.</p>
              )}
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}

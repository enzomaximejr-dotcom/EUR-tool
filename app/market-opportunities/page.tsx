import OpportunitiesView from "../../components/OpportunitiesView";

export default function MarketOpportunitiesPage() {
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Market Opportunities</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Runs the VANTAGE signal engine on the symbols you choose and groups the results into the five signal levels, with the
          evidence for and against each one.
        </p>
      </div>
      <OpportunitiesView />
    </div>
  );
}

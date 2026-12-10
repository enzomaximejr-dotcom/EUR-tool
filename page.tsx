import AnalysisView from "../../components/AnalysisView";

export default function AnalysisPage() {
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Signal analysis</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Runs the VANTAGE engine on real candles from Twelve Data. Educational analysis, not financial advice.
        </p>
      </div>
      <AnalysisView />
    </div>
  );
}

import ScannerView from "../../components/ScannerView";

export default function TrendScannerPage() {
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Trend Scanner</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Finds the clearest trends among the symbols you choose, ranked by trend strength and data quality.
        </p>
      </div>
      <ScannerView />
    </div>
  );
}

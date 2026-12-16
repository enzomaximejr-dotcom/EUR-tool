import RiskCalculator from "../../components/RiskCalculator";
import StopTargetPlanner from "../../components/StopTargetPlanner";

export default function RiskCalculatorPage() {
  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">Risk Calculator</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">
          Position size, reward-to-risk and potential profit and loss for forex, stocks, crypto, indices, metals and CFDs.
        </p>
      </div>
      <RiskCalculator />
      <StopTargetPlanner />
    </div>
  );
}

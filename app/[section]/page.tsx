import { notFound } from "next/navigation";
import Panel from "../../components/Panel";
import NotConnected from "../../components/NotConnected";
import { sections } from "../../lib/sections";

export const dynamicParams = false;

const dedicated: string[] = ["forex","crypto","stocks","commodities","analysis","trend-scanner","market-opportunities","ai-analyst","economic-calendar","strategy-library","backtesting","risk-calculator","trading-journal","watchlists","settings"];

export function generateStaticParams() {
  return sections.filter((s) => !dedicated.includes(s.slug)).map((s) => ({ section: s.slug }));
}

export default async function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = sections.find((s) => s.slug === section);
  if (!item) notFound();

  return (
    <div className="flex flex-col gap-3 p-3">
      <div>
        <h1 className="text-xl font-bold text-neutral-100">{item.title}</h1>
        <p className="mt-1 max-w-2xl text-sm text-neutral-500">{item.description}</p>
      </div>

      <Panel title="Status">
        <NotConnected what={item.title} />
        <p className="mt-2 text-xs text-neutral-600">Planned for Phase {item.phase}. No sample or invented data is shown.</p>
      </Panel>

      <Panel title="Planned coverage">
        <div className="flex flex-wrap gap-1">
          {item.planned.map((p) => (
            <span key={p} className="rounded bg-neutral-900 px-2 py-1 text-xs text-neutral-400">
              {p}
            </span>
          ))}
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-3">
        <Panel title="Market overview">
          <NotConnected what="Overview" />
        </Panel>
        <Panel title="Analysis tools">
          <NotConnected what="Analysis" />
        </Panel>
        <Panel title="Opportunity ranking">
          <NotConnected what="Ranking" />
        </Panel>
      </div>
    </div>
  );
}

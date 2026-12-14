export default function NotConnected({ what }: { what: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-neutral-500">
      <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
      <span>{what}: no data source connected yet.</span>
    </div>
  );
}

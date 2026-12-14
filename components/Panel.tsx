import type { ReactNode } from "react";

export default function Panel({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"rounded-md border border-neutral-800 bg-[#0d1014] p-3 " + className}>
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
      {children}
    </section>
  );
}

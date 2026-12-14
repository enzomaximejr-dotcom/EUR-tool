"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sections } from "../lib/sections";

const items = [{ href: "/", title: "Overview" }].concat(
  sections.map((s) => ({ href: "/" + s.slug, title: s.title }))
);

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <>
      <nav
        aria-label="Main"
        className="hidden w-56 shrink-0 overflow-y-auto border-r border-neutral-800 bg-[#0d1014] p-2 md:block"
      >
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                "block rounded px-3 py-2 text-sm transition-colors " +
                (active ? "bg-neutral-800 text-green-400" : "text-neutral-400 hover:bg-neutral-900 hover:text-white")
              }
            >
              {item.title}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label="Main mobile"
        className="flex gap-1 overflow-x-auto border-b border-neutral-800 bg-[#0d1014] p-2 md:hidden"
      >
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                "whitespace-nowrap rounded px-3 py-1 text-xs " +
                (active ? "bg-neutral-800 text-green-400" : "text-neutral-400")
              }
            >
              {item.title}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

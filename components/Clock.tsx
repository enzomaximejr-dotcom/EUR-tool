"use client";
import { useEffect, useState } from "react";

const fmt = (d: Date, timeZone?: string) =>
  d.toLocaleTimeString("en-GB", { timeZone, hour12: false });

export default function Clock() {
  // null on the server, so server and browser render the same first HTML
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) return null;

  return (
    <div className="fixed bottom-3 right-3 z-50 rounded-lg border border-white/10 bg-black/70 px-3 py-2 font-mono text-sm text-white">
      <div>Local {fmt(now)}</div>
      <div className="text-white/60">UTC&nbsp;&nbsp; {fmt(now, "UTC")}</div>
    </div>
  );
}

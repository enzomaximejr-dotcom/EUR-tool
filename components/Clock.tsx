"use client";
import { useEffect, useState } from "react";

// Typical local business hours for each forex centre
const SESSIONS = [
  { name: "Sydney", zone: "Australia/Sydney", open: 7, close: 16 },
  { name: "Tokyo", zone: "Asia/Tokyo", open: 9, close: 18 },
  { name: "London", zone: "Europe/London", open: 8, close: 17 },
  { name: "New York", zone: "America/New_York", open: 8, close: 17 },
];

const fmt = (d: Date, timeZone?: string) =>
  d.toLocaleTimeString("en-GB", { timeZone, hourCycle: "h23" });

function zoned(d: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, weekday: "short", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: get("weekday"), hour: Number(get("hour")) };
}

// Forex week: Sunday 17:00 to Friday 17:00, New York time (holidays ignored)
function weekendClosed(d: Date) {
  const { day, hour } = zoned(d, "America/New_York");
  return day === "Sat" || (day === "Sun" && hour < 17) || (day === "Fri" && hour >= 17);
}

export default function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const closed = now ? weekendClosed(now) : true;

  return (
    <div
      style={{
        position: "fixed", right: 12, bottom: 12, zIndex: 9999, minWidth: 180,
        padding: "8px 12px", borderRadius: 8, border: "1px solid #444",
        background: "#111", color: "#fff", font: "13px monospace",
      }}
    >
      <div>Local {now ? fmt(now) : "--:--:--"}</div>
      <div style={{ opacity: 0.6, marginBottom: 6 }}>UTC&nbsp;&nbsp; {now ? fmt(now, "UTC") : "--:--:--"}</div>
      {SESSIONS.map((s) => {
        const hour = now ? zoned(now, s.zone).hour : -1;
        const open = !closed && hour >= s.open && hour < s.close;
        return (
          <div key={s.name} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
            <span>{s.name}</span>
            <span style={{ color: open ? "#4ade80" : "#888" }}>{open ? "Open" : "Closed"}</span>
          </div>
        );
      })}
    </div>
  );
}

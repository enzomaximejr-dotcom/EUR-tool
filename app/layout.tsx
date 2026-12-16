import Clock from "../components/Clock";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Sidebar from "../components/Sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "VANTAGE",
  description: "Trading intelligence platform. Educational analysis, not financial advice.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-[#0b0d10] text-neutral-200 antialiased">
        <div className="flex h-screen flex-col">
          <header className="flex items-center justify-between border-b border-neutral-800 px-4 py-2">
            <span className="flex items-center gap-2 text-lg font-bold tracking-widest text-green-400"><img src="/logo-small.png" alt="" width={28} height={28} className="rounded" />VANTAGE</span>
            <span className="text-xs text-neutral-500">Timezone: Africa/Kigali</span>
          </header>
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <Sidebar />
            <div className="min-w-0 flex-1 overflow-y-auto">
              {children}
              <footer className="border-t border-neutral-800 p-3 text-xs text-neutral-600">
                Educational analysis only. Not personalised financial advice. Technical signals are not predictions.
              </footer>
            </div>
          </div>
        </div>
         <Clock />
      </body>
    </html>
  );
}

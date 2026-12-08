import { existsSync, mkdirSync, writeFileSync } from "node:fs";

if (existsSync("app/layout.tsx") || existsSync("src/app/layout.tsx")) {
  console.log("setup-app: app directory already present.");
  process.exit(0);
}

mkdirSync("app", { recursive: true });

writeFileSync("app/globals.css", [
  "@tailwind base;",
  "@tailwind components;",
  "@tailwind utilities;",
  "body { background: #0b0d10; color: #e6e8eb; }",
  "",
].join("\n"));

writeFileSync("app/layout.tsx", [
  'import type { ReactNode } from "react";',
  'import "./globals.css";',
  "export const metadata = { title: 'VANTAGE' };",
  "export default function RootLayout({ children }: { children: ReactNode }) {",
  '  return (<html lang="en"><body>{children}</body></html>);',
  "}",
  "",
].join("\n"));

writeFileSync("app/page.tsx", [
  "export default function Page() {",
  '  return (<main className="min-h-screen p-6"><h1 className="text-2xl font-bold tracking-widest text-green-400">VANTAGE</h1></main>);',
  "}",
  "",
].join("\n"));

console.log("setup-app: created app/.");

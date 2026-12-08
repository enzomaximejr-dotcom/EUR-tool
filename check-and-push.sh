#!/usr/bin/env bash
# Run from the repo root (the folder containing package.json).
set -e
for f in package.json app/layout.tsx app/page.tsx app/globals.css tailwind.config.ts postcss.config.mjs tsconfig.json next.config.mjs open-next.config.ts wrangler.jsonc; do
  [ -f "$f" ] || { echo "MISSING: $f"; exit 1; }
done
if git check-ignore -q app/layout.tsx; then echo "app/ is git-ignored. Fix .gitignore."; exit 1; fi
bun install
bun run build
git add -A
git commit -m "VANTAGE shell" || true
git push
echo "--- tracked files ---"
git ls-files | grep -E "^app/|^package.json|^bun.lock"
echo "DONE: Cloudflare will rebuild now."

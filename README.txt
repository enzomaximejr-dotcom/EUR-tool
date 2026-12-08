VANTAGE shell - complete project (includes package.json)

1. Put these files at the ROOT of your repo (package.json must sit next to app/).
   Delete any old bun.lock / bun.lockb / package-lock.json first.
2. Run:
     bun install
     bun run build
   The build must finish without errors before you push.
3. Commit everything INCLUDING the new bun.lock:
     git add -A
     git commit -m "VANTAGE shell"
     git push
4. Cloudflare settings:
     Build command:  npx opennextjs-cloudflare build
     Deploy command: npx opennextjs-cloudflare deploy
     Root directory: /

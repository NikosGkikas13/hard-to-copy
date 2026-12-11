# Web apps (Next.js, React, Vite)

## What reaches the user

- Everything in client components (`"use client"`) and every module they import.
- Env vars with a public prefix are inlined into the bundle: `NEXT_PUBLIC_*`, `VITE_*`. Never put a secret or a rule value behind those prefixes.
- **Props passed from a server component to a client component** are serialized into the page (RSC payload). Passing a whole DB object or a rules table leaks it even though the server component itself never ships. Pass only the fields the UI renders.
- Everything in `dist/` (Vite) or `out/` (static export). For Next.js, `.next/static` ships; `.next/server` does not.

## Keep crown jewels server-only

- Put the logic in a module that starts with `import 'server-only'`. The build then fails if any client component imports it. This is the single most useful guard in Next.js.
- Call it from a server component, a route handler (`app/api/.../route.ts`) or a server action.
- Server actions are public HTTP endpoints. Validate their input and apply auth and rate limits like any API.
- Vite and plain React have no server: crown-jewel logic needs a real backend endpoint (serverless function, API route). Do not "hide" it in the bundle.

## Live UI (sliders, previews)

Use "public estimate, private truth" (patterns.md #3): compute from the public price table on the client, then call the server (debounced, ~200–300 ms) for the authoritative quote that includes private rules. The final price at checkout always comes from the server.

## Build settings

- Next.js: leave `productionBrowserSourceMaps` off (default).
- Vite: leave `build.sourcemap` off, or use `'hidden'` if you upload maps to an error tracker, then delete the `.map` files from the deploy output.
- Feature flags: evaluate on the server and send only this user's evaluated values. Some flag SDKs ship the whole flag config to the browser; check.

## Check

```bash
npm run build
node <skill-dir>/scripts/exposure-check.mjs .       # Next.js: scans .next/static automatically
node <skill-dir>/scripts/exposure-check.mjs dist    # Vite
```
For Next.js the script also scans prerendered pages (`.next/server/app/**/*.html|.rsc|.body`), which are served to users. Dynamically rendered pages only exist at runtime: `curl` them from `next start` and grep the HTML for the same strings.

Then search the client output for a distinctive string from the crown jewel (e.g. `grep -rE "acme\.com|globex" .next/static .next/server/app`), not a bare number, to confirm the rule really left the bundle.

---
name: hard-to-copy
description: Use when building or reviewing an app that ships code to users' browsers or devices (web, mobile, games, Electron, AI features) and it involves pricing, discounts, partner or customer lists, scores, leaderboards, rewards, premium unlocks, quotas, LLM prompts or tuned algorithms; or when the user mentions copying, cloning, reverse engineering, cheating, piracy or leaked prompts or keys.
---

# Hard to copy

## Overview

Everything shipped to a browser or device is readable, and AI reverse-engineering tools turn it into a working copy in days. Keep the logic that took real work or encodes a business deal on the server, ship only results, and check the build. This raises the cost of copying and stops cheating and leaks. It does not make an app uncopyable: behavior can still be watched and rebuilt.

If the feature has no crown jewel or sensitive logic (plain CRUD, UI-only, a todo list), say "Little to gain from hard-to-copy here" in one line and build normally.

## Step 1: Read the guides

references/patterns.md, then the platform guide: references/web.md, references/mobile.md, references/games.md or references/ai-apps.md.

## Step 2: Exposure table (REQUIRED before writing the feature's code)

| Logic | Class | Runs on | Reason |
|---|---|---|---|

Classes:
- **Crown jewel:** decides money, access, rewards or rank; contains a deal or a list (partners, customers, discounts); took tuning; is a prompt, chain, model setup or eval data.
- **Sensitive:** a user gains by faking it (scores, time, purchases, roles, quotas, streaks, who qualifies for a discount).
- **Commodity:** UI, formatting, and anything already public (e.g. the price table on the pricing page).

Crown jewel and sensitive rows run on the server. A row may stay on the client only if Reason names a concrete constraint (runs every frame, sub-100 ms feedback, offline, per-call cost) and the mitigation from patterns.md, or says "unavoidable" (e.g. single-player gameplay tuning). Every client-side crown jewel goes under "Still copyable" in the report.

## Step 3: Build

Apply the patterns from Step 1. Sensitive rows get at least the minimum check from the guide now, not "later".

## Step 4: Check the build (REQUIRED)

```bash
node <skill-dir>/scripts/exposure-check.mjs <build output | .apk | .ipa>
```
Then grep the client output for one distinctive string from each crown jewel (a partner domain, a prompt phrase, a rule name), not a bare number like `0.15`. Fix every HIGH finding. If the app cannot be built here, say so and give the user the commands.

## Step 5: Report, in this shape

1. **Exposure table** (final).
2. **Check:** the command run and its summary line, plus the grep results (or "not run" and the commands).
3. **Still copyable:** what an outsider can rebuild by using or watching the app. Always at least one line.
4. **Moat ideas** (optional, at most two): features that need data from all users (patterns.md #7).

For an audit of existing code: do Steps 1, 2, 4 and 5 and propose changes; apply them only if asked.

## Excuses that mean stop

| Thought | Do instead |
|---|---|
| "Compute it on the client so it's instant" | Public estimate on the client, private rule on the server (patterns.md #3) |
| "Shortcut now, add protection once cheaters appear" | Add the guide's minimum check now |
| "If it's confidential, the user can move it later" | Deals and lists are confidential by default; move it and mention it |
| "Minified or obfuscated, so it's protected" | That slows reading by minutes; it is not protection |
| "Put everything on the server to be safe" | Commodity stays on the client; latency and cost are real |

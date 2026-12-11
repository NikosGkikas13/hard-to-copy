# hard-to-copy

A Claude Code skill that makes your coding agent build apps that are harder to copy, cheat and leak.

Everything you ship to a browser or a phone can be read. AI reverse-engineering tools now turn a shipped app into a working copy in days. Coding agents make this worse: they put logic wherever is quickest, which is often the client.

## The problem, in one example

I asked a coding agent, with no special instructions, to build a pricing page:

> Price = seats × $12. 10+ seats get 10% off, 50+ get 20% off. Customers with an email at acme.com or globex.com get an extra 15% off. Update the price live as the slider moves.

It shipped the partner list and the 15% rule to every visitor's browser, so the price would update instantly. With this skill loaded, the same agent showed an instant estimate from the public prices and kept the partner rule on the server.

Same prompts, same model, with and without the skill:

| App | Without the skill | With the skill |
|---|---|---|
| Pricing page | Partner list and discount shipped in the browser bundle | Public estimate in the browser; partner rule on the server, tied to a verified email |
| Browser game leaderboard | Accepted any score the browser sent | Server re-runs the player's inputs and computes the score itself |
| AI app (Claude) | Rate limits deferred to "later" | Prompt on the server, rate limits, and a canary string that catches word-for-word prompt leaks |
| Mobile app (Expo + Supabase) | Already good | Also good; rejects check-ins dated by a changed device clock |
| Todo app | n/a | Left alone: "Little to gain here" |

## What the skill does

1. **Classifies logic before writing code.** Each piece is a crown jewel (pricing rules, deals, prompts, tuned algorithms), sensitive (anything a user gains by faking: scores, purchases, streaks) or commodity (UI, forms, public info).
2. **Keeps crown jewels and sensitive logic on the server**, unless there's a stated reason not to (per-frame gameplay, offline use, cost).
3. **Checks the build** with a scanner that looks at what users actually receive.
4. **Reports** what is still copyable, honestly.

It covers web apps (Next.js, React, Vite), AI apps, games, and mobile (native, React Native, Expo, Flutter).

## The scanner

`scripts/exposure-check.mjs` works on its own, without the skill. It has no dependencies; it needs only Node 18+.

```bash
node skills/hard-to-copy/scripts/exposure-check.mjs .                 # Next.js project (scans client files + prerendered pages)
node skills/hard-to-copy/scripts/exposure-check.mjs dist              # Vite / static build
node skills/hard-to-copy/scripts/exposure-check.mjs app-release.apk   # Android (.apk / .aab)
node skills/hard-to-copy/scripts/exposure-check.mjs MyApp.ipa         # iOS, your own export
```

It flags leaked API keys (values masked in the output), LLM prompts shipped to the client, source maps, internal and staging URLs, and readable mobile JS bundles. It exits with code 1 if anything high-severity is found, so it can run in CI.

## Install

```bash
git clone https://github.com/NikosGkikas13/hard-to-copy.git
cp -R hard-to-copy/skills/hard-to-copy ~/.claude/skills/
```

Start a new Claude Code session. The skill turns on by itself when you build something involving pricing, scores, premium features, prompts and similar logic, or you can call it with `/hard-to-copy`.

## Limits

- **It makes copying harder; it doesn't make apps uncopyable.** Anyone can still watch how your app behaves and rebuild it. Keeping logic on the server hides *how*, not *what*.
- **The before/after results come from an agent's written answers**, not from deployed apps.
- **The mobile guidance hasn't been tested on real `.apk` or `.ipa` builds yet.**
- The scanner uses pattern matching. It catches common leaks, not all of them.

Issues and pull requests are welcome, especially real-world scanner false positives and misses.

## License

MIT

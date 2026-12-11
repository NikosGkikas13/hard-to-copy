# Patterns for keeping logic hard to copy

Each pattern: what it is, when to use it, what it costs.

## 1. Server decides, client displays

The client sends inputs and shows results. The rule that turns inputs into a result lives only on the server.

- Use for: prices, discounts, scores that matter, rewards, access, AI chains.
- Cost: one network round trip per decision.

## 2. Results, not rules

API responses carry the outcome (`{ total: 1840 }`), never the tables, weights, thresholds or intermediate values that produced it (`{ tiers: [...], partnerDiscount: 0.15 }`).

- Use for: every endpoint that serves a crown jewel. This is where most leaks happen after logic was "moved to the server".
- Cost: none.

## 3. Public estimate, private truth

When the UI must react instantly (slider, live preview), compute an estimate on the client from data that is already public (e.g. the price table on your pricing page). Apply the private parts (partner deals, risk adjustments, hidden rules) on the server for the authoritative number.

- Use for: live calculators and previews.
- Cost: two code paths; the client estimate can differ from the final number, so label it.

## 4. Fetch, don't bundle

Tuning values, prices, feature flags and level data are fetched at runtime instead of compiled into the app. Send only the values this user needs (evaluated flags, not the full flag config).

- Use for: game tuning, remote config, flags, anything you change often.
- Cost: needs a cache and a fallback for offline. Values are still visible at runtime to a determined person, but a copy becomes a frozen snapshot while you keep changing.

## 5. Verify, don't trust

Never accept a client's claim about anything that matters: scores, purchases, time, streaks, roles. The server re-checks with its own data (server time, receipt validation, replays, attestation).

Eligibility (partner discounts, roles, plans) comes from a verified identity: a signed-in session with a verified email, SSO or a server-side record. Never from a value the user types.

- Use for: leaderboards, in-app purchases, streaks, anything a cheater gains from.
- Cost: extra server work; replays need deterministic game logic.

## 6. Guard the oracle

A server endpoint that answers "what would happen if…" can be called thousands of times to map the hidden rules. Require auth, rate-limit per user, round or bucket outputs where precision is not needed, and alert on sweep patterns (many near-identical requests varying one input).

- Use for: quote engines, scoring/risk APIs, ranking, AI endpoints.
- Cost: small; tune limits so real users never hit them.

## 7. Network moat

Features that improve with every user (aggregate data, shared fingerprints, cross-customer alerts) cannot exist in a copy that starts with zero users. Suggest these; never build them unasked.

## Trade-offs to state out loud

| Concern | Ask | If yes |
|---|---|---|
| Latency | Does the user need feedback in under ~100 ms? | Pattern 3, or keep on client |
| Offline | Must it work with no network? | Cache last server result; server re-verifies on sync |
| Cost | Will this run millions of times per day? | Keep cheap, low-value logic on the client |
| Complexity | Is the logic worth protecting at all? | If not, leave it on the client and say so |

## What none of this stops

Hiding *how* does not hide *what*. Anyone can watch the app's behavior and rebuild it. These patterns raise the cost of copying and stop cheating and leaks; they do not make a product uncopyable. Say so in the report.

# Mobile apps (native, React Native, Expo, Flutter)

## Assume the whole app package is readable

- Android APK/AAB unzip; Java/Kotlin bytecode decompiles to near-source.
- React Native / Expo: the JS bundle is either plain JavaScript or Hermes bytecode; public decompilers recover readable logic from both.
- Flutter: compiled to native code, harder to read but reversible with effort.
- iOS: App Store builds are encrypted, but decrypted copies are routinely produced on jailbroken devices.
- Expo: `EXPO_PUBLIC_*` env vars and `app.json` / `app.config` `extra` values are inlined into the app.

## Apps that talk to the database directly (Firebase, Supabase)

The access rules *are* the business logic. Check:
- Firestore/RTDB rules are never `allow read, write: if true`; Supabase has row-level security enabled on every table.
- Fields that matter (premium status, streak counts, balances, rewards, roles) are **written only by server functions** (Cloud Functions, Edge Functions). Clients can read them, never write them.
- The Supabase `service_role` key never ships in the app (the exposure check flags it).

## In-app purchases and premium

- Validate receipts on the server (App Store Server API, Google Play Developer API, or a service like RevenueCat via webhooks). Store the entitlement on the server.
- The app asks the server "is this user premium?"; it never unlocks from a local flag alone.
- Premium features that compute something valuable (e.g. advanced stats): compute on the server if the computation is the value. If it is cheap and local, a patched app can unlock it; state that trade-off instead of over-building.

## Time, streaks and offline

- **Never trust the device clock.** Streaks, cooldowns and daily rewards use server timestamps; users can change the phone's clock.
- Offline: let the app record actions locally and show the last server-decided state; the server re-validates when the device syncs (e.g. decides whether a streak-freeze applies).

## Proving requests come from the real app

Use App Attest (iOS) and Play Integrity (Android), or Firebase App Check which wraps both, on endpoints that grant value. Scripts and cloned apps then fail.

## Remote config

Prices, tuning, feature flags and copy that change often come from the server (Firebase Remote Config or your own endpoint), with a cached fallback.

## Weak extras

Certificate pinning and obfuscation (R8/ProGuard) slow casual inspection only. Mention them as optional; never present them as protection.

## Check

```bash
node <skill-dir>/scripts/exposure-check.mjs app-release.apk
node <skill-dir>/scripts/exposure-check.mjs MyApp.ipa      # your own export, not an App Store download
npx expo export && node <skill-dir>/scripts/exposure-check.mjs dist   # Expo
```

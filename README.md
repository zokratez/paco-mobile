# PACO Mobile

Native Expo app for PACO (bundle ID `com.ooabisabi.paco`). It is the iOS/Android client that signs in against the existing PACO Supabase project and adds food scanning, daily health signals, and a chat coach.

## What is in the tree

- `App.tsx` and `components/` — screens for auth, home, food scanning, HealthKit signals, logging, and Fantasma chat.
- `lib/` — Supabase client, food-scanner providers, HealthKit, secure storage, and a RevenueCat module that is staged as configuration only (the native IAP SDK is not wired up yet).
- `supabase/migrations/` — database migrations used by this app.
- `.env.example` — the public environment variable names the app expects. Put real values in a local `.env` that is not committed.

The original Phase 0 work was a small auth baseline on Expo SDK 54. The tree has grown from there; this README matches the current code.

## Scripts

```sh
npx tsc --noEmit
npx expo config --type public
npm run ios
```

# PACO Mobile

Native iOS foundation for PACO.

## Phase 0 Step 1

This repo is intentionally small. It proves the native app can run and authenticate against the existing PACO Supabase project before adding scanners, HealthKit, logging, or paid native surfaces.

### Decisions

- Expo SDK 54 clean baseline, after the Huh?-seeded dependency graph produced Hermes redboxes.
- App Store bundle id for the PACO Health IAP build: `com.ooabisabi.pacopeptide`.
- Permanent App Group: `group.com.ooabisabi.paco`.
- Placeholder display name: `PACO`.
- Supabase auth reuses the existing PACO project and profiles/RLS.
- RevenueCat powers native IAP. The entitlement id is lowercase `pro`, and the monthly product id is `paco_pro_monthly`.
- No HealthKit permissions are requested in this step.

### Verification

```sh
npx tsc --noEmit
npx expo config --type public
npm run ios
```

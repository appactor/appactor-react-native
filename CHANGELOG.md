# Changelog

## 0.4.3

- Pin iOS `AppActorPlugin 0.4.4` to keep the `evaluate` revision in sync and match Android’s handling of `trackExposure` failures.
- Pin Android `com.appactor:appactor-plugin:4.0.4` to await holdout experiment evaluation, preserve exposures when the same user logs in again, and use passive entitlement lookup.

## 0.4.2

- Added `AppActor.instance.trackExposure(experimentKey)` for manual explicit experiment exposure reporting and optional `exposureToken` on `AppActorExperimentAssignment`.
- Pin iOS `AppActorPlugin 0.4.3` and Android `com.appactor:appactor-plugin:4.0.3` (holdout offering suppression, deterministic override order, passive `cachedOfferings`, `X-AppActor-Experiment-Sticky-Action` handling, signed `exposureToken` proofs, and 7-day offline experiment TTL).

## 0.4.1

- Added Wave 8C parity models (`promotional` ownership, `non_renewing_subscription`, `grace` status alias) and contract tests.
- Pin iOS `AppActorPlugin 0.4.2` and Android `com.appactor:appactor-plugin:4.0.2` (CDN `catalog-v1`, cold-launch disk SWR, negative experiment TTL + 24h revision lock, dynamic customer polling TTL, and persistent exposure retry queue).

## 0.4.0

- **Breaking**: Remove third-party integration identifiers, ad identifiers, ad consent / IAB TCF collection, general attribution / URL attribution / Play Install Referrer collection, and provider push token forwarding.
- Keep Apple Search Ads (`enableSearchAdsTracking()`, `getAsaDiagnostics()`, `getPendingAsaPurchaseEventCount()`, `getAsaFirstInstallOnDevice()`, `getAsaFirstInstallOnAccount()`), core purchases, subscriptions, entitlements, identity, custom attributes, and profile helpers.
- Pin iOS `AppActorPlugin 0.4.0` and Android `com.appactor:appactor-plugin:4.0.0`.

## 0.3.8

- Delegate `collectAttributionFromUrl()` natively through `collect_attribution_from_url` with automatic `1003` fallback for older native plugins.
- Split the TypeScript SDK entry point into modular domain files (`types`, `bridge`, `attributes`, `purchases`, `paywall`, `appactor`) while preserving all 102 exports and public signatures, and add React Native 0.85+ New Architecture TurboModule support (`NativeAppActor` spec + codegen).
- Add cross-SDK bridge contract tests (`contract/bridge.json`) verifying all 53 canonical integration identifiers, profile clearing, IAB TCF consent, and 22 attribution URL vectors.
- Pin iOS `AppActorPlugin 0.3.10` (IDFA deletion HoL protection and native URL attribution bridge) and Android `com.appactor:appactor-plugin:3.0.11` (native URL attribution bridge).

## 0.3.7

- Enable `collectIabTcfConsent()` on iOS and declare UserDefaults access in the privacy manifest. Keep the fallback for older native plugins.
- Align the reported React Native version with `package.json` and check it in tests.
- Send explicit nulls for undefined email, display name, phone number and push token values.
- Reject non-string integration identifier types and values with a client-side validation error before calling the native bridge.
- Pin iOS `AppActorPlugin 0.3.9` for in-memory IDFA delivery, ATT rechecks, first-install attribute transfer and project-scoped receipt storage.
- Pin Android `com.appactor:appactor-plugin:3.0.10` for advertising ID rotation, verified rejection handling, durable consent delivery, project isolation and R8 fixes.

## 0.3.6

- Bumped native SDK pins to iOS `AppActorPlugin 0.3.7` (`AppActor 0.3.7`: project-scoped attribute queues, attribution length parity, `collectDeviceIdentifiers()` account-switch race guard, early ASA `installDate`, `ThisDeviceOnly` device Keychain marker) and Android `com.appactor:appactor-plugin:3.0.7` (`appactor-android 3.0.7`: zero-disk ad-ID alias protection, prior-account + single-attempt LAT revocation, and project-scoped queues).

## 0.3.5

- Bumped native SDK pins to iOS `AppActorPlugin 0.3.6` (`AppActor 0.3.6`, with simplified `PrivacyInfo.xcprivacy`) and Android `com.appactor:appactor-plugin:3.0.6` (`appactor-android 3.0.6`, with `INTERNET` permission and R8 Full Mode Tink rules).
- Added 11 new `AppActorIntegrationIdentifier` keys (53 total wire keys matching iOS, Android, and API) and reserved support for the 7 new `$` system attributes.
- Added `setAdConsent({ adUserData, adPersonalization, tcString })` (with `exactOptionalPropertyTypes` compatibility) and Android `collectIabTcfConsent()` (safe no-op on iOS).
- Updated `fbclid -> fbc` attribution formatting to milliseconds (`fb.1.<ms>.<fbclid>`) and hardened invisible whitespace validation.

## 0.3.4

- Bumped native SDK pins to iOS `AppActorPlugin 0.3.4` and Android `com.appactor:appactor-plugin:3.0.4`, resolving Android `CancellationException` bridge hangs, 3-day Play auto-refund edge cases, and iOS offline StoreKit / retry backoff issues.
- Serialized iOS `StartupEvents` (`@MainActor` + 64-event pre-subscribe buffer) and marked Android `invalidated` `@Volatile` to eliminate bridge startup/teardown races.
- Added structural duck-typing for plain `{ apple, google }` API key objects, remapped colliding bridge error codes (`1001/1002/1004` -> `1097–1099`), and hardened UTF-8 byte length / string comparison / `Date` validation helpers.

## 0.3.3

- Bumped native SDK pins to iOS `AppActorPlugin 0.3.3` and Android `com.appactor:appactor-plugin:3.0.3`.
- Align campaign source fields and reject invisible URL values. Stop pending link writes on identity changes and continue campaign delivery after an individual identifier fails.
- Added 33 integration identifier keys while preserving the original nine wire values.
- Added `collectAttributionFromUrl` for campaign parameters and TikTok, Google and Meta click IDs.
- Preserved `OneSignalPlayerId` as `onesignal_id` and added `OneSignalExternalId` as `onesignal_external_id`.

# Changelog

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

# Changelog

## Unreleased

- Align campaign source fields and reject invisible URL values. Stop pending link writes on identity changes and continue campaign delivery after an individual identifier fails.
- Added 33 integration identifier keys while preserving the original nine wire values.
- Added `collectAttributionFromUrl` for campaign parameters and TikTok, Google and Meta click IDs.
- Preserved `OneSignalPlayerId` as `onesignal_id` and added `OneSignalExternalId` as `onesignal_external_id`. Native SDK versions are unchanged.

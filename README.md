# AppActor React Native

Server-authoritative in-app purchase infrastructure for React Native on iOS and Android.

This package mirrors the current AppActor Flutter SDK surface as closely as possible on top of the shared native AppActor plugin layer:

- React Native `0.85.3`
- iOS `16.0+`
- Android `minSdk 26`
- Native dependencies:
  - iOS `AppActorPlugin 0.3.10`
  - Android `com.appactor:appactor-plugin:3.0.11`

## Installation

```sh
npm install appactor-react-native
```

or

```sh
yarn add appactor-react-native
```

### iOS

CocoaPods Trunk became read-only on December 2, 2026, so resolve `AppActor` and `AppActorPlugin` (`0.3.10`) directly from GitHub in your app's `ios/Podfile`:

```ruby
pod 'AppActor', :git => 'https://github.com/appactor/appactor-ios.git', :tag => '0.3.10'
pod 'AppActorPlugin', :git => 'https://github.com/appactor/appactor-ios.git', :tag => '0.3.10'
```

After installing JS dependencies, install the pods:

```sh
cd ios
pod install
```

If you are upgrading an existing app from an older version, update the locked pods:

```sh
cd ios
pod update AppActor AppActorPlugin AppactorReactNative
```

## Quick Start

```tsx
import {
  AppActor,
  AppActorAsaOptions,
  AppActorLogLevel,
  AppActorOptions,
} from 'appactor-react-native';

// Use the shared singleton instance. Direct construction is intentionally blocked.
// Optional: pass ASA settings directly, like Flutter's named `options:` payload.
AppActor.instance.enableSearchAdsTracking(
  new AppActorAsaOptions(true, false, true)
);

// Non-blocking: configures local state immediately and syncs with the
// backend in the background without stalling app launch.
await AppActor.instance.configure('pk_YOUR_PUBLIC_API_KEY', {
  appUserId: 'user_123',
  options: new AppActorOptions(AppActorLogLevel.Debug),
});

await AppActor.instance.enableInstallReferrer();

const offerings = await AppActor.instance.getOfferings();
const monthly = offerings.current!.monthly!;
const result = await AppActor.instance.purchasePackage(monthly, {
  placement: 'onboarding_paywall',
});

if (result.isPurchased) {
  const isPremium = result.customerInfo?.hasActiveEntitlement('premium') ?? false;
} else if (result.isQueued) {
  // Store purchase succeeded, but backend receipt verification is queued for retry.
  // Provisional entitlements (when available) are in result.customerInfo; final
  // server confirmation arrives via onCustomerInfoUpdated / onReceiptPipelineEvent.
} else if (result.isPending) {
  // Awaiting external approval (e.g. Ask to Buy or slow Play payment).
} else if (result.isCancelled) {
  // User dismissed the payment sheet.
}
```

## Offerings & Experiments

```ts
// All offerings — `offerings.all` is keyed by `offeringKey` (the dashboard
// "lookup key", falling back to backend `id` when unset).
const offerings = await AppActor.instance.getOfferings();
offerings.current;                          // the current offering
offerings.all['onboarding'];                // O(1) lookup by offeringKey
offerings.allOfferings;                     // AppActorOffering[], current first
offerings.offering('onboarding');           // checks all[keyOrId], falls back to id / offeringKey
offerings.getOffering('onboarding');        // by offeringKey
const onboarding = await AppActor.instance.getOffering('onboarding'); // fetch + lookup in one call

// Package subscription period, introductory/promotional offers, and Play pricing phases
const annual = offerings.current?.annual;
if (annual?.hasFreeTrial) {
  const intro = annual.introductoryOffer;   // AppActorSubscriptionOffer (iOS & Android)
  console.log(intro?.period.value, intro?.period.unit, intro?.localizedPriceString);
}
annual?.subscriptionPeriod;                 // AppActorSubscriptionPeriod | null
annual?.isEligibleForIntroOffer;            // boolean (iOS StoreKit 2 & Google Play)
annual?.promotionalOffers;                  // readonly AppActorSubscriptionOffer[] (iOS)
annual?.pricingPhases;                      // readonly AppActorPricingPhase[] (Android)

// Experiments — never null, so no null-checks (cache-first with automatic exposure reporting)
const paywall = await AppActor.instance.getExperiment('paywall_test');
if (paywall.isVariant('annual_first')) showAnnualFirst();
paywall.variantKey;                         // 'control', 'annual_first', … or null when not enrolled
paywall.target;                             // AppActorExperimentTarget | null
paywall.isHoldout;                          // boolean

const showOnboarding = (await AppActor.instance.getExperiment('has_onboard')).boolValue(true);
const title = (await AppActor.instance.getExperiment('onboarding_flow')).get('title') ?? 'Welcome';
```

## API Overview

The React Native SDK exposes the same major surfaces as Flutter:

- Lifecycle:
  `enableSearchAdsTracking()`, `configure()`, `reset()`, `sdkVersion()`, `setLogLevel()`, `enableInstallReferrer()`
- Identity:
  `logIn()`, `logOut()`, `getAppUserId()`, `getIsAnonymous()`
- Commerce:
  `purchasePackage()`, `restorePurchases()`, `syncPurchases()`, `quietSyncPurchases()`, `drainReceiptQueueAndRefreshCustomer()`
- Data and cache:
  `getCustomerInfo()`, `getOfferings()`, `getOffering()`, `getCachedOfferings()`, `getCachedRemoteConfigs()`, `getCachedCustomerInfo()`, `activeEntitlementKeysOffline()`, `getStorefront()`, `getStoreCapabilities()`
- Customer data:
  `setAttributes()`, `setAttribute()`, `unsetAttribute()`, `setEmail()`, `setDisplayName()`, `setPhoneNumber()`, `setPushToken()`, `setAdConsent()`, `collectIabTcfConsent()`, `collectDeviceIdentifiers()`
- Attribution and integrations:
  `setIntegrationIdentifier()`, `unsetIntegrationIdentifier()`, `setCustomIntegrationIdentifier()`, `unsetCustomIntegrationIdentifier()`, `updateAttribution()`, `collectAttributionFromUrl()`
- Remote config and experiments:
  `getRemoteConfigs()`, `getExperiment()`, `getExperimentAssignment()`, `getRemoteConfig()`, `getRemoteConfigBool()`, `getRemoteConfigString()`, `getRemoteConfigNumber()`, `getRemoteConfigInt()`
- iOS-only helpers:
  `presentOfferCodeRedeemSheet()`, `getAsaDiagnostics()`, `getPendingAsaPurchaseEventCount()`, `getAsaFirstInstallOnDevice()`, `getAsaFirstInstallOnAccount()`, `purchaseFromIntent()`
- Diagnostics events:
  `onSdkLog`

## Purchase Sync Semantics

These three flows are intentionally different and should not be treated as aliases:

```ts
await AppActor.instance.syncPurchases();
await AppActor.instance.quietSyncPurchases(); // Deprecated alias of syncPurchases()
await AppActor.instance.drainReceiptQueueAndRefreshCustomer();
```

- `syncPurchases()` is the quiet store sync API.
- `quietSyncPurchases()` is kept for backward compatibility.
- `drainReceiptQueueAndRefreshCustomer()` is the explicit receipt-queue drain path.

## Customer Attributes

Use `setAttribute()` and `setAttributes()` only for developer-defined custom keys.

```ts
import {
  AppActor,
  AppActorAttribution,
  AppActorAttributionProvider,
  AppActorAttributeValue,
  AppActorIntegrationIdentifier,
} from 'appactor-react-native';

await AppActor.instance.setAttributes({
  favorite_category: 'watch_faces',
  last_seen: new Date(),
  flags: AppActorAttributeValue.boolList([true, false]),
});

await AppActor.instance.setAttributes(
  new Map([
    ['favorite_category', 'watch_faces'],
    ['trial', true],
  ])
);

await AppActor.instance.setEmail('user@example.com');
await AppActor.instance.setDisplayName('Ada Lovelace');
await AppActor.instance.setIntegrationIdentifier(
  AppActorIntegrationIdentifier.AppsFlyerId,
  'af-user-123'
);
await AppActor.instance.updateAttribution(
  new AppActorAttribution({
    provider: AppActorAttributionProvider.Adjust,
    campaign: 'spring_sale',
  })
);
```

Important validation rules:

- Custom keys cannot be empty.
- Custom keys cannot exceed 64 characters.
- Custom keys cannot use `$`, `appactor.`, or `integration.` prefixes.
- Custom values cannot be `null`; use `unsetAttribute(key)` for deletion.
- Supported custom values are strings, finite numbers, booleans, flat primitive lists such as arrays or `Set`, and `Date` values.
- Attribute collections can be passed either as plain objects or iterable `[key, value]` entries such as `Map`.

More detail:

- [Customer attributes and profile context](docs/customer-attributes.md)

### Advertising consent

Requires iOS `AppActorPlugin` 0.3.5+ and Android `appactor-plugin` 3.0.5+ (bundled by default in `0.3.8` via iOS `0.3.10` and Android `3.0.11`).

```ts
await AppActor.instance.setAdConsent({ adUserData: false, adPersonalization: false });
await AppActor.instance.collectIabTcfConsent();
```

Pass the user's Google DMA choices and optional IAB TCF v2 `tcString` to
`setAdConsent`. Omitted or null fields stay unchanged. A TC string must
contain 1–1024 UTF-8 bytes and no whitespace. On iOS and Android,
`collectIabTcfConsent()` reads `IABTCF_TCString` from default preferences
once per call. With AppActorPlugin 0.3.7, the iOS bridge forwards the TC
string through `setAdConsent`. Newer plugins can read it directly.
On web, both methods skip storage and transmission. Input validation still applies.

### Campaign links and integration IDs

Pass a trusted incoming link to `await AppActor.instance.collectAttributionFromUrl(url)` after consent.
The helper reads only the query. It saves `ttclid`, `gclid`, `gbraid` and
`wbraid` as integration IDs. The first available ID in that order, then
`fbclid`, becomes `click_id`. The raw `fbclid` is kept in attribution
metadata. A valid `fbclid` also creates one `fbc` integration ID in the
format `fb.1.<timestampMs>.<fbclid>` using Unix time in milliseconds.

`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content` and
`utm_id` map to source, medium, campaign, keyword, creative and campaign ID.
The provider is `deep_link`. The first valid `utm_source` sets `source`,
`network` and `provider_name`, with `deep_link` as the fallback. The first
valid value wins per key. Empty values, control characters, zero-width spaces,
byte order marks and oversized values are skipped. Limits in UTF-16 units
are 8192 per link, 64 for source, 120 for campaign ID and 255 for other
values. No full URL or IP is sent.

`AppActorIntegrationIdentifier` supports 53 keys. `OneSignalPlayerId` still sends
`onesignal_id`. Use `OneSignalExternalId` for `onesignal_external_id`.
Await link collection before switching users. A reset, login, logout or new
configuration on this instance stops the remaining writes. If an ID write
fails, the helper still attempts the other IDs and campaign for the same
user and reports the error. The helper works with the current native pins.
Additional device IDs from `collectDeviceIdentifiers()` require iOS
`AppActorPlugin 0.3.3+` and Android `com.appactor:appactor-plugin:3.0.3+`. On iOS, IDFA requires existing ATT authorization
and host-loaded AppTrackingTransparency and AdSupport. On Android, GAID and
App Set ID require their respective optional Play Services libraries.

## Event Streams

Subscribe once and keep the returned subscription so you can remove it when the screen unmounts (except `onPurchaseIntent`, see [Purchase intents](#purchase-intents-ios)):

```ts
const customerSub = AppActor.instance.onCustomerInfoUpdated.listen((info) => {
  console.log('customer_info_updated', info.activeEntitlementKeys);
});

const receiptSub = AppActor.instance.onReceiptPipelineEvent.listen((event) => {
  console.log('receipt_pipeline_event', event.type, event.productId);
});

const deferredSub = AppActor.instance.onDeferredPurchaseResolved.listen((event) => {
  console.log('deferred_purchase_resolved', event.productId);
});

const sdkLogSub = AppActor.instance.onSdkLog.listen((event) => {
  console.log('sdk_log', event.level, event.category, event.message);
});

customerSub.remove();
receiptSub.remove();
deferredSub.remove();
sdkLogSub.remove();
```

`sdk_log` entries are also printed automatically in debug builds, matching Flutter's default diagnostics behavior. `onSdkLog` is for advanced tooling and custom inspection; production app flow should not depend on those events.

### Purchase intents (iOS)

On iOS 16.4+, purchases the user starts in the App Store (promoted in-app purchases, win-back offers) arrive through `onPurchaseIntent`, and nothing is bought until the app calls `purchaseFromIntent(intent)`. Register a listener that does so early, in your app's entry file before or right after `configure()`, and keep it for the app's lifetime. Don't tie it to a screen or remove it on unmount:

```ts
// App entry file, module scope
AppActor.instance.onPurchaseIntent.listen((intent) => {
  AppActor.instance
    .purchaseFromIntent(intent)
    .catch((error) => console.warn('purchaseFromIntent failed', error));
});
```

Intents that arrive while no `onPurchaseIntent` listener exists, for example during a cold launch from the App Store before your listener is registered, are held in memory and handed to the next listener. The hold lives in the JS context, so a JS reload loses it. An intent is forgotten five minutes after it arrived, and `reset()` drops held intents. Android never emits purchase intents.

## Platform Notes

- `configure()` is non-blocking: it initializes local SDK state immediately and performs initial backend sync asynchronously so app startup is never blocked on the network.
- Call `enableSearchAdsTracking()` before `configure()` if you use Apple Search Ads attribution.
- Call `enableInstallReferrer()` after `configure()` on Android if you want Google Play Install Referrer collection.
- `purchasePackage()` returns `AppActorPurchaseStatus.Queued` (`result.isQueued`) when the store transaction succeeded locally while backend receipt submission was queued for retry; `result.purchaseInfo?.quantity` reflects the purchased quantity (default `1`).
- `getAppUserId()` returns `null` before configure, and `getIsAnonymous()` returns `true`.
- iOS-only APIs throw on non-iOS platforms.
- `getStorefront()` returns `null` on iOS and only queries the native store on Android, matching the current Flutter contract.
- Promoted purchase intents and `purchaseFromIntent()` require iOS `16.4+`.

## Example App

The repo includes a real example app in [`example/`](example) that exercises:

- auto-bootstrap configure, reset, and full snapshot refresh
- sdk version and identity reads
- login and logout
- attribution update via `updateAttribution()`
- offerings and customer fetches
- structured customer/offering/config/ASA summaries plus raw JSON inspection
- restore, sync, quiet sync, and queue drain
- remote config and experiment reads
- offline entitlement keys and storefront reads
- purchase flow against current offering packages
- customer-info, receipt, deferred-purchase, and purchase-intent event streams
- ASA diagnostics, pending ASA helpers, and first-install checks on iOS
- offer-code redemption and promoted purchase intents on iOS

See [example/README.md](example/README.md) for exact setup steps.

## Development

```sh
yarn install
yarn typecheck
yarn test --runInBand
yarn prepare
```

## License

MIT

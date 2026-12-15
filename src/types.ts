export const appActorReactNativeVersion = '0.3.8';

export type JsonObject = Record<string, unknown>;
export type JsonMap<T> = Record<string, T>;

export type AppActorEventSubscription = {
  remove: () => void;
};

export function isRecord(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function compareStrings(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

export function isoDate(value: Date): string {
  if (!Number.isFinite(value.getTime())) throw new Error('Invalid Date.');
  return value.toISOString();
}

function normalizeForEquality(
  value: unknown,
  seen: WeakSet<object> = new WeakSet()
): unknown {
  if (value instanceof Date) {
    return isoDate(value);
  }
  if (value instanceof Set) {
    return Array.from(value)
      .map((item) => normalizeForEquality(item, seen))
      .sort((left, right) =>
        compareStrings(JSON.stringify(left) ?? '', JSON.stringify(right) ?? '')
      );
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeForEquality(item, seen));
  }
  if (isRecord(value)) {
    if (seen.has(value)) {
      return '[Circular]';
    }
    seen.add(value);
    const normalized = Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => typeof item !== 'function')
        .sort(([left], [right]) => compareStrings(left, right))
        .map(([key, item]) => [key, normalizeForEquality(item, seen)])
    );
    seen.delete(value);
    return normalized;
  }
  return value;
}

export function appActorModelEquals(left: unknown, right: unknown): boolean {
  return (
    JSON.stringify(normalizeForEquality(left)) ===
    JSON.stringify(normalizeForEquality(right))
  );
}

export function byteLength(value: string): number {
  // Count UTF-8 bytes on Hermes versions without TextEncoder. Lone surrogates
  // occupy three bytes as the replacement character.
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asInteger(value: unknown): number | undefined {
  const numberValue = asNumber(value);
  return numberValue == null ? undefined : Math.trunc(numberValue);
}

export function ensureRecord(value: unknown): JsonObject {
  return isRecord(value) ? value : {};
}

export function requireRecord(value: unknown, fieldName: string): JsonObject {
  if (!isRecord(value)) {
    throw new Error(`${fieldName} must be an object.`);
  }
  return value;
}

export function requireString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string.`);
  }
  return value;
}

export function optionalString(value: unknown, fieldName: string): string | undefined {
  return value == null ? undefined : requireString(value, fieldName);
}

function requireBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${fieldName} must be a boolean.`);
  }
  return value;
}

export function optionalBoolean(
  value: unknown,
  fieldName: string
): boolean | undefined {
  return value == null ? undefined : requireBoolean(value, fieldName);
}

export function requireInteger(value: unknown, fieldName: string): number {
  const integerValue = asInteger(value);
  if (integerValue == null) {
    throw new Error(`${fieldName} must be a number.`);
  }
  return integerValue;
}

export function optionalInteger(value: unknown, fieldName: string): number | undefined {
  return value == null ? undefined : requireInteger(value, fieldName);
}

function requireNumber(value: unknown, fieldName: string): number {
  const numberValue = asNumber(value);
  if (numberValue == null) {
    throw new Error(`${fieldName} must be a number.`);
  }
  return numberValue;
}

export function optionalNumber(value: unknown, fieldName: string): number | undefined {
  return value == null ? undefined : requireNumber(value, fieldName);
}

export function optionalStringArray(value: unknown, fieldName: string): string[] {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error(`${fieldName} must be an array.`);
  }
  return value.map((item, index) =>
    requireString(item, `${fieldName}[${index}]`)
  );
}

export function optionalObjectArray<T>(
  value: unknown,
  fieldName: string,
  mapper: (entry: JsonObject) => T
): T[] {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new Error(`${fieldName} must be an array.`);
  }
  return value.map((entry) => mapper(requireRecord(entry, `${fieldName}[]`)));
}

export function mapStringRecord(
  value: unknown,
  fieldName: string
): Record<string, string> | undefined {
  if (value == null) {
    return undefined;
  }
  const record = requireRecord(value, fieldName);
  return Object.fromEntries(
    Object.entries(record).map(([key, item]) => [
      key,
      requireString(item, `${fieldName}.${key}`),
    ] as const)
  );
}

export function isIterable(value: unknown): value is Iterable<unknown> {
  return (
    value != null &&
    typeof (value as { [Symbol.iterator]?: unknown })[Symbol.iterator] ===
      'function'
  );
}

export function mapValues<T>(
  value: unknown,
  mapper: (entry: JsonObject) => T
): JsonMap<T> {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      mapper(requireRecord(item, key)),
    ] as const)
  );
}

export function mapListValues<T>(
  value: unknown,
  mapper: (entry: JsonObject) => T
): JsonMap<T[]> {
  if (!isRecord(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (!Array.isArray(item)) {
        throw new Error(`${key} must be an array.`);
      }
      return [
        key,
        item.map((entry, index) =>
          mapper(requireRecord(entry, `${key}[${index}]`))
        ),
      ] as const;
    })
  );
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item, index) => requireString(item, `[${index}]`));
}

export function mapStringLists(value: unknown): JsonMap<string[]> {
  if (value == null) {
    return {};
  }
  const record = requireRecord(value, 'value');
  return Object.fromEntries(
    Object.entries(record).map(([key, item]) => {
      if (!Array.isArray(item)) {
        throw new Error(`${key} must be an array.`);
      }
      return [
        key,
        item.map((entry, index) => requireString(entry, `${key}[${index}]`)),
      ] as const;
    })
  );
}

export enum AppActorLogLevel {
  Debug = 'debug',
  Verbose = 'verbose',
  Info = 'info',
  Warn = 'warn',
  Error = 'error',
}

export enum AppActorStore {
  PlayStore = 'play_store',
  AppStore = 'app_store',
  Stripe = 'stripe',
  Promotional = 'promotional',
  Unknown = 'unknown',
}

export enum AppActorPackageType {
  Weekly = 'weekly',
  Monthly = 'monthly',
  TwoMonth = 'two_month',
  ThreeMonth = 'three_month',
  SixMonth = 'six_month',
  Annual = 'annual',
  Lifetime = 'lifetime',
  Consumable = 'consumable',
  Custom = 'custom',
}

export enum AppActorProductType {
  Subscription = 'subscription',
  NonConsumable = 'non_consumable',
  Consumable = 'consumable',
  Unknown = 'unknown',
}

export enum AppActorOwnershipType {
  Purchased = 'purchased',
  FamilyShared = 'family_shared',
  Unknown = 'unknown',
}

export enum AppActorPeriodType {
  Weekly = 'weekly',
  Monthly = 'monthly',
  TwoMonth = 'two_month',
  ThreeMonth = 'three_month',
  SixMonth = 'six_month',
  Annual = 'annual',
  Lifetime = 'lifetime',
  Normal = 'normal',
  Trial = 'trial',
  Intro = 'intro',
  Unknown = 'unknown',
}

export enum AppActorSubscriptionStatus {
  Active = 'active',
  GracePeriod = 'grace_period',
  BillingRetry = 'billing_retry',
  Paused = 'paused',
  OnHold = 'on_hold',
  Expired = 'expired',
  Revoked = 'revoked',
  Upgraded = 'upgraded',
  Unknown = 'unknown',
}

export enum AppActorCancellationReason {
  CustomerCancelled = 'customer_cancelled',
  DeveloperCancelled = 'developer_cancelled',
  Unknown = 'unknown',
}

export enum AppActorConfigValueType {
  Boolean = 'boolean',
  Number = 'number',
  String = 'string',
  Json = 'json',
  Unknown = 'unknown',
}

export enum AppActorStoreCapability {
  Purchases = 'purchases',
  Subscriptions = 'subscriptions',
  InAppProducts = 'in_app_products',
  PurchaseHistory = 'purchase_history',
  Storefront = 'storefront',
}

export enum AppActorSubscriptionReplacementMode {
  WithTimeProration = 'with_time_proration',
  ChargeProrated = 'charge_prorated',
  WithoutProration = 'without_proration',
  ChargeFullPrice = 'charge_full_price',
  Deferred = 'deferred',
}

export enum AppActorIntegrationIdentifier {
  AppsFlyerId = 'appsflyer_id',
  AdjustId = 'adjust_adid',
  BranchId = 'branch_id',
  FirebaseAppInstanceId = 'firebase_app_instance_id',
  AmplitudeUserId = 'amplitude_user_id',
  AmplitudeDeviceId = 'amplitude_device_id',
  MixpanelDistinctId = 'mixpanel_distinct_id',
  FacebookAnonymousId = 'fb_anon_id',
  OneSignalPlayerId = 'onesignal_id',
  PostHogDistinctId = 'posthog_distinct_id',
  SegmentAnonymousId = 'segment_anonymous_id',
  SegmentUserId = 'segment_user_id',
  BrazeExternalId = 'braze_external_id',
  CustomerIoId = 'customer_io_id',
  CleverTapId = 'clevertap_id',
  MParticleId = 'mparticle_id',
  IterableUserId = 'iterable_user_id',
  StatsigUserId = 'statsig_user_id',
  OneSignalExternalId = 'onesignal_external_id',
  IntercomUserId = 'intercom_user_id',
  AirshipChannelId = 'airship_channel_id',
  AirshipNamedUserId = 'airship_named_user_id',
  SingularId = 'singular_id',
  TenjinId = 'tenjin_id',
  AirbridgeDeviceId = 'airbridge_device_id',
  KochavaDeviceId = 'kochava_device_id',
  Fbp = 'fbp',
  Fbc = 'fbc',
  FbLoginId = 'fb_login_id',
  Ttclid = 'ttclid',
  Ttp = 'ttp',
  TikTokExternalId = 'tiktok_external_id',
  Gclid = 'gclid',
  Gbraid = 'gbraid',
  Wbraid = 'wbraid',
  ScClickId = 'sc_click_id',
  ScCookie1 = 'sc_cookie1',
  GaClientId = 'ga_client_id',
  Idfa = 'idfa',
  Idfv = 'idfv',
  GpsAdid = 'gps_adid',
  AppSetId = 'app_set_id',
  AppMetricaProfileId = 'appmetrica_profile_id',
  AppMetricaDeviceId = 'appmetrica_device_id',
  CleverTapObjectId = 'clevertap_object_id',
  CleverTapIdentity = 'clevertap_identity',
  MParticleMpid = 'mpid',
  AppsFlyerCustomerUserId = 'appsflyer_customer_user_id',
  BrazeId = 'braze_id',
  BrazeAlias = 'braze_alias',
  CustomerIoCioId = 'cio_id',
  FireAdid = 'fire_adid',
  AndroidId = 'android_id',
}

export enum AppActorAttributionProvider {
  AppleSearchAds = 'apple_search_ads',
  GoogleAds = 'google_ads',
  Meta = 'meta',
  TikTok = 'tiktok',
  Snap = 'snap',
  AppsFlyer = 'appsflyer',
  Adjust = 'adjust',
  Branch = 'branch',
  Firebase = 'firebase',
  Custom = 'custom',
}

export enum AppActorAttributionStatus {
  NonOrganic = 'non_organic',
  Organic = 'organic',
  Unattributed = 'unattributed',
  Unresolved = 'unresolved',
  Error = 'error',
  Unknown = 'unknown',
}

export enum AppActorPurchaseStatus {
  Purchased = 'purchased',
  Queued = 'queued',
  Cancelled = 'cancelled',
  Pending = 'pending',
  Restored = 'restored',
  Unknown = 'unknown',
}

export enum AppActorSubscriptionPeriodUnit {
  Day = 'day',
  Week = 'week',
  Month = 'month',
  Year = 'year',
  Unknown = 'unknown',
}

export enum AppActorSubscriptionOfferType {
  Introductory = 'introductory',
  Promotional = 'promotional',
  WinBack = 'winBack',
  Unknown = 'unknown',
}

export enum AppActorOfferPaymentMode {
  FreeTrial = 'freeTrial',
  PayAsYouGo = 'payAsYouGo',
  PayUpFront = 'payUpFront',
  Unknown = 'unknown',
}

export enum AppActorRecurrenceMode {
  InfiniteRecurring = 'infinite_recurring',
  FiniteRecurring = 'finite_recurring',
  NonRecurring = 'non_recurring',
  Unknown = 'unknown',
}

export enum AppActorVerificationResult {
  NotRequested = 'notRequested',
  Verified = 'verified',
  VerifiedOnDevice = 'verifiedOnDevice',
  Failed = 'failed',
}

function fromEnumValue<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T,
  aliases: Record<string, T> = {}
): T {
  if (typeof value !== 'string') {
    return fallback;
  }
  if (allowed.includes(value as T)) {
    return value as T;
  }
  return Object.prototype.hasOwnProperty.call(aliases, value)
    ? aliases[value]!
    : fallback;
}

export function parseStore(value: unknown): AppActorStore {
  return fromEnumValue(
    Object.values(AppActorStore),
    value,
    AppActorStore.Unknown,
    {
      playStore: AppActorStore.PlayStore,
      appStore: AppActorStore.AppStore,
    }
  );
}

export function parsePackageType(value: unknown): AppActorPackageType {
  return fromEnumValue(
    Object.values(AppActorPackageType),
    value,
    AppActorPackageType.Custom,
    {
      two_months: AppActorPackageType.TwoMonth,
      twoMonth: AppActorPackageType.TwoMonth,
      three_months: AppActorPackageType.ThreeMonth,
      threeMonth: AppActorPackageType.ThreeMonth,
      six_months: AppActorPackageType.SixMonth,
      sixMonth: AppActorPackageType.SixMonth,
    }
  );
}

export function parseProductType(value: unknown): AppActorProductType {
  return fromEnumValue(
    Object.values(AppActorProductType),
    value,
    AppActorProductType.Unknown,
    {
      nonConsumable: AppActorProductType.NonConsumable,
    }
  );
}

export function parseOwnershipType(value: unknown): AppActorOwnershipType {
  return fromEnumValue(
    Object.values(AppActorOwnershipType),
    value,
    AppActorOwnershipType.Unknown,
    {
      familyShared: AppActorOwnershipType.FamilyShared,
    }
  );
}

export function parsePeriodType(value: unknown): AppActorPeriodType {
  return fromEnumValue(
    Object.values(AppActorPeriodType),
    value,
    AppActorPeriodType.Unknown,
    {
      twoMonth: AppActorPeriodType.TwoMonth,
      threeMonth: AppActorPeriodType.ThreeMonth,
      sixMonth: AppActorPeriodType.SixMonth,
    }
  );
}

export function parseSubscriptionStatus(value: unknown): AppActorSubscriptionStatus {
  return fromEnumValue(
    Object.values(AppActorSubscriptionStatus),
    value,
    AppActorSubscriptionStatus.Unknown,
    {
      gracePeriod: AppActorSubscriptionStatus.GracePeriod,
      billingRetry: AppActorSubscriptionStatus.BillingRetry,
      onHold: AppActorSubscriptionStatus.OnHold,
    }
  );
}

export function parseCancellationReason(value: unknown): AppActorCancellationReason {
  return fromEnumValue(
    Object.values(AppActorCancellationReason),
    value,
    AppActorCancellationReason.Unknown,
    {
      customerCancelled: AppActorCancellationReason.CustomerCancelled,
      developerCancelled: AppActorCancellationReason.DeveloperCancelled,
    }
  );
}

function parseConfigValueType(value: unknown): AppActorConfigValueType {
  return fromEnumValue(
    Object.values(AppActorConfigValueType),
    value,
    AppActorConfigValueType.Unknown
  );
}

export function parseStoreCapability(value: unknown): AppActorStoreCapability | null {
  const parsed = fromEnumValue(
    Object.values(AppActorStoreCapability),
    value,
    '' as AppActorStoreCapability,
    {
      inAppProducts: AppActorStoreCapability.InAppProducts,
      purchaseHistory: AppActorStoreCapability.PurchaseHistory,
    }
  );
  return parsed || null;
}

export function parsePurchaseStatus(value: unknown): AppActorPurchaseStatus {
  if (value === 'success') {
    return AppActorPurchaseStatus.Purchased;
  }
  return fromEnumValue(
    Object.values(AppActorPurchaseStatus),
    value,
    AppActorPurchaseStatus.Unknown
  );
}

export function parseVerificationResult(value: unknown): AppActorVerificationResult {
  return fromEnumValue(
    Object.values(AppActorVerificationResult),
    value,
    AppActorVerificationResult.NotRequested
  );
}

export function parseSubscriptionPeriodUnit(
  value: unknown
): AppActorSubscriptionPeriodUnit {
  if (typeof value !== 'string') {
    return AppActorSubscriptionPeriodUnit.Unknown;
  }
  return fromEnumValue(
    Object.values(AppActorSubscriptionPeriodUnit),
    value.toLowerCase(),
    AppActorSubscriptionPeriodUnit.Unknown
  );
}

export function parseSubscriptionOfferType(
  value: unknown
): AppActorSubscriptionOfferType {
  return fromEnumValue(
    Object.values(AppActorSubscriptionOfferType),
    value,
    AppActorSubscriptionOfferType.Unknown,
    {
      win_back: AppActorSubscriptionOfferType.WinBack,
      winback: AppActorSubscriptionOfferType.WinBack,
    }
  );
}

export function parseOfferPaymentMode(value: unknown): AppActorOfferPaymentMode {
  return fromEnumValue(
    Object.values(AppActorOfferPaymentMode),
    value,
    AppActorOfferPaymentMode.Unknown,
    {
      free_trial: AppActorOfferPaymentMode.FreeTrial,
      pay_as_you_go: AppActorOfferPaymentMode.PayAsYouGo,
      discounted_recurring: AppActorOfferPaymentMode.PayAsYouGo,
      discountedRecurring: AppActorOfferPaymentMode.PayAsYouGo,
      pay_up_front: AppActorOfferPaymentMode.PayUpFront,
      single_payment: AppActorOfferPaymentMode.PayUpFront,
      singlePayment: AppActorOfferPaymentMode.PayUpFront,
    }
  );
}

export function parseRecurrenceMode(value: unknown): AppActorRecurrenceMode {
  return fromEnumValue(
    Object.values(AppActorRecurrenceMode),
    value,
    AppActorRecurrenceMode.Unknown,
    {
      infiniteRecurring: AppActorRecurrenceMode.InfiniteRecurring,
      finiteRecurring: AppActorRecurrenceMode.FiniteRecurring,
      nonRecurring: AppActorRecurrenceMode.NonRecurring,
    }
  );
}

export function appActorLogLevelWireValue(value: AppActorLogLevel): string {
  return value;
}

export function appActorLogLevelFromString(value: string): AppActorLogLevel {
  return fromEnumValue(
    Object.values(AppActorLogLevel),
    value,
    AppActorLogLevel.Info
  );
}

export function appActorStoreWireValue(value: AppActorStore): string {
  return value;
}

export function appActorStoreFromString(value: string): AppActorStore {
  return parseStore(value);
}

export function appActorPackageTypeWireValue(
  value: AppActorPackageType
): string {
  return value;
}

export function appActorPackageTypeFromString(
  value: string
): AppActorPackageType {
  return parsePackageType(value);
}

export function appActorProductTypeWireValue(
  value: AppActorProductType
): string {
  return value;
}

export function appActorProductTypeFromString(
  value: string
): AppActorProductType {
  return parseProductType(value);
}

export function appActorOwnershipTypeWireValue(
  value: AppActorOwnershipType
): string {
  return value;
}

export function appActorOwnershipTypeFromString(
  value: string
): AppActorOwnershipType {
  return parseOwnershipType(value);
}

export function appActorPeriodTypeWireValue(
  value: AppActorPeriodType
): string {
  return value;
}

export function appActorPeriodTypeFromString(value: string): AppActorPeriodType {
  return parsePeriodType(value);
}

export function appActorSubscriptionStatusWireValue(
  value: AppActorSubscriptionStatus
): string {
  return value;
}

export function appActorSubscriptionStatusFromString(
  value: string
): AppActorSubscriptionStatus {
  return parseSubscriptionStatus(value);
}

export function appActorCancellationReasonWireValue(
  value: AppActorCancellationReason
): string {
  return value;
}

export function appActorCancellationReasonFromString(
  value: string
): AppActorCancellationReason {
  return parseCancellationReason(value);
}

export function appActorConfigValueTypeWireValue(
  value: AppActorConfigValueType
): string {
  return value;
}

export function appActorConfigValueTypeFromString(
  value: string
): AppActorConfigValueType {
  return parseConfigValueType(value);
}

export function appActorStoreCapabilityWireValue(
  value: AppActorStoreCapability
): string {
  return value;
}

export function appActorStoreCapabilityFromString(
  value: string | null | undefined
): AppActorStoreCapability | null {
  if (value == null) {
    return null;
  }
  return parseStoreCapability(value);
}

export function appActorSubscriptionReplacementModeWireValue(
  value: AppActorSubscriptionReplacementMode
): string {
  return value;
}

export function appActorSubscriptionReplacementModeFromString(
  value: string | null | undefined
): AppActorSubscriptionReplacementMode | null {
  if (value == null) {
    return null;
  }
  const parsed = fromEnumValue(
    Object.values(AppActorSubscriptionReplacementMode),
    value,
    '' as AppActorSubscriptionReplacementMode,
    {
      withTimeProration: AppActorSubscriptionReplacementMode.WithTimeProration,
      chargeProrated: AppActorSubscriptionReplacementMode.ChargeProrated,
      withoutProration: AppActorSubscriptionReplacementMode.WithoutProration,
      chargeFullPrice: AppActorSubscriptionReplacementMode.ChargeFullPrice,
    }
  );
  return parsed || null;
}

export function appActorIntegrationIdentifierWireValue(
  value: AppActorIntegrationIdentifier
): string {
  return value;
}

export function appActorIntegrationIdentifierFromString(
  value: string | null | undefined
): AppActorIntegrationIdentifier | null {
  if (value == null) {
    return null;
  }
  const parsed = fromEnumValue(
    Object.values(AppActorIntegrationIdentifier),
    value,
    '' as AppActorIntegrationIdentifier,
    {
      appsFlyerId: AppActorIntegrationIdentifier.AppsFlyerId,
      adjustId: AppActorIntegrationIdentifier.AdjustId,
      branchId: AppActorIntegrationIdentifier.BranchId,
      firebaseAppInstanceId:
        AppActorIntegrationIdentifier.FirebaseAppInstanceId,
      amplitudeUserId: AppActorIntegrationIdentifier.AmplitudeUserId,
      amplitudeDeviceId: AppActorIntegrationIdentifier.AmplitudeDeviceId,
      mixpanelDistinctId: AppActorIntegrationIdentifier.MixpanelDistinctId,
      facebookAnonymousId: AppActorIntegrationIdentifier.FacebookAnonymousId,
      oneSignalPlayerId: AppActorIntegrationIdentifier.OneSignalPlayerId,
      postHogDistinctId: AppActorIntegrationIdentifier.PostHogDistinctId,
      segmentAnonymousId: AppActorIntegrationIdentifier.SegmentAnonymousId,
      segmentUserId: AppActorIntegrationIdentifier.SegmentUserId,
      brazeExternalId: AppActorIntegrationIdentifier.BrazeExternalId,
      customerIoId: AppActorIntegrationIdentifier.CustomerIoId,
      cleverTapId: AppActorIntegrationIdentifier.CleverTapId,
      mParticleId: AppActorIntegrationIdentifier.MParticleId,
      iterableUserId: AppActorIntegrationIdentifier.IterableUserId,
      statsigUserId: AppActorIntegrationIdentifier.StatsigUserId,
      oneSignalExternalId: AppActorIntegrationIdentifier.OneSignalExternalId,
      intercomUserId: AppActorIntegrationIdentifier.IntercomUserId,
      airshipChannelId: AppActorIntegrationIdentifier.AirshipChannelId,
      airshipNamedUserId: AppActorIntegrationIdentifier.AirshipNamedUserId,
      singularId: AppActorIntegrationIdentifier.SingularId,
      tenjinId: AppActorIntegrationIdentifier.TenjinId,
      airbridgeDeviceId: AppActorIntegrationIdentifier.AirbridgeDeviceId,
      kochavaDeviceId: AppActorIntegrationIdentifier.KochavaDeviceId,
      fbp: AppActorIntegrationIdentifier.Fbp,
      fbc: AppActorIntegrationIdentifier.Fbc,
      fbLoginId: AppActorIntegrationIdentifier.FbLoginId,
      ttclid: AppActorIntegrationIdentifier.Ttclid,
      ttp: AppActorIntegrationIdentifier.Ttp,
      tikTokExternalId: AppActorIntegrationIdentifier.TikTokExternalId,
      gclid: AppActorIntegrationIdentifier.Gclid,
      gbraid: AppActorIntegrationIdentifier.Gbraid,
      wbraid: AppActorIntegrationIdentifier.Wbraid,
      scClickId: AppActorIntegrationIdentifier.ScClickId,
      scCookie1: AppActorIntegrationIdentifier.ScCookie1,
      gaClientId: AppActorIntegrationIdentifier.GaClientId,
      idfa: AppActorIntegrationIdentifier.Idfa,
      idfv: AppActorIntegrationIdentifier.Idfv,
      gpsAdid: AppActorIntegrationIdentifier.GpsAdid,
      appSetId: AppActorIntegrationIdentifier.AppSetId,
      appMetricaProfileId: AppActorIntegrationIdentifier.AppMetricaProfileId,
      appMetricaDeviceId: AppActorIntegrationIdentifier.AppMetricaDeviceId,
      cleverTapObjectId: AppActorIntegrationIdentifier.CleverTapObjectId,
      cleverTapIdentity: AppActorIntegrationIdentifier.CleverTapIdentity,
      mParticleMpid: AppActorIntegrationIdentifier.MParticleMpid,
      appsFlyerCustomerUserId: AppActorIntegrationIdentifier.AppsFlyerCustomerUserId,
      brazeId: AppActorIntegrationIdentifier.BrazeId,
      brazeAlias: AppActorIntegrationIdentifier.BrazeAlias,
      customerIoCioId: AppActorIntegrationIdentifier.CustomerIoCioId,
      fireAdid: AppActorIntegrationIdentifier.FireAdid,
      androidId: AppActorIntegrationIdentifier.AndroidId,
    }
  );
  return parsed || null;
}

export function appActorAttributionProviderWireValue(
  value: AppActorAttributionProvider
): string {
  return value;
}

export function appActorAttributionProviderFromString(
  value: string | null | undefined
): AppActorAttributionProvider | null {
  if (value == null) {
    return null;
  }
  const parsed = fromEnumValue(
    Object.values(AppActorAttributionProvider),
    value,
    '' as AppActorAttributionProvider,
    {
      appleSearchAds: AppActorAttributionProvider.AppleSearchAds,
      googleAds: AppActorAttributionProvider.GoogleAds,
      appsFlyer: AppActorAttributionProvider.AppsFlyer,
    }
  );
  return parsed || null;
}

export function appActorAttributionStatusWireValue(
  value: AppActorAttributionStatus
): string {
  return value;
}

export function appActorAttributionStatusFromString(
  value: string | null | undefined
): AppActorAttributionStatus | null {
  if (value == null) {
    return null;
  }
  const parsed = fromEnumValue(
    Object.values(AppActorAttributionStatus),
    value,
    '' as AppActorAttributionStatus,
    {
      nonOrganic: AppActorAttributionStatus.NonOrganic,
    }
  );
  return parsed || null;
}

export function appActorPurchaseStatusWireValue(
  value: AppActorPurchaseStatus
): string {
  return value;
}

export function appActorPurchaseStatusFromString(
  value: string
): AppActorPurchaseStatus {
  return parsePurchaseStatus(value);
}

export function appActorVerificationResultWireValue(
  value: AppActorVerificationResult
): string {
  return value;
}

export function appActorVerificationResultIsVerified(
  value: AppActorVerificationResult
): boolean {
  return (
    value === AppActorVerificationResult.Verified ||
    value === AppActorVerificationResult.VerifiedOnDevice
  );
}

export function appActorVerificationResultFromString(
  value: string
): AppActorVerificationResult {
  return parseVerificationResult(value);
}

export function appActorSubscriptionPeriodUnitWireValue(
  value: AppActorSubscriptionPeriodUnit
): string {
  return value;
}

export function appActorSubscriptionPeriodUnitFromString(
  value: string
): AppActorSubscriptionPeriodUnit {
  return parseSubscriptionPeriodUnit(value);
}

export function appActorSubscriptionOfferTypeWireValue(
  value: AppActorSubscriptionOfferType
): string {
  return value;
}

export function appActorSubscriptionOfferTypeFromString(
  value: string
): AppActorSubscriptionOfferType {
  return parseSubscriptionOfferType(value);
}

export function appActorOfferPaymentModeWireValue(
  value: AppActorOfferPaymentMode
): string {
  return value;
}

export function appActorOfferPaymentModeFromString(
  value: string
): AppActorOfferPaymentMode {
  return parseOfferPaymentMode(value);
}

export function appActorRecurrenceModeWireValue(
  value: AppActorRecurrenceMode
): string {
  return value;
}

export function appActorRecurrenceModeFromString(
  value: string
): AppActorRecurrenceMode {
  return parseRecurrenceMode(value);
}

export class AppActorError extends Error {
  readonly code: number;
  readonly detail?: string;
  readonly requestId?: string;
  readonly scope?: string;
  readonly retryAfterSeconds?: number;

  static readonly codeNullResponse = 1097;
  static readonly codeInvalidJson = 1098;
  static readonly codeNativeBridge = 1099;
  static readonly codeNotConfigured = 2001;
  static readonly codeAlreadyConfigured = 2002;
  static readonly codeValidation = 2003;
  static readonly codeNotAvailable = 2004;
  static readonly codeNetwork = 2005;
  static readonly codeDecoding = 2006;
  static readonly codeServer = 2007;
  static readonly codeStoreProductsMissing = 2008;
  static readonly codeCustomerNotFound = 2009;
  static readonly codePurchaseFailed = 2010;
  static readonly codeReceiptPostFailed = 2011;
  static readonly codeReceiptQueuedForRetry = 2012;
  static readonly codePurchaseInProgress = 2013;
  static readonly codeProductNotAvailable = 2014;
  static readonly codeSignatureVerification = 2015;
  static readonly codeInvalidOffer = 2016;
  static readonly codePurchaseIneligible = 2017;
  static readonly codeUnknown = 2099;

  constructor(options: {
    code: number;
    message: string;
    detail?: string;
    requestId?: string;
    scope?: string;
    retryAfterSeconds?: number;
  }) {
    super(options.message);
    this.name = 'AppActorError';
    this.code = options.code;
    this.detail = options.detail;
    this.requestId = options.requestId;
    this.scope = options.scope;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  get isPluginError(): boolean {
    return this.code >= 1000 && this.code < 2000;
  }

  get isSdkError(): boolean {
    return this.code >= 2000;
  }

  get isTransient(): boolean {
    return this.detail?.includes('transient=true') === true;
  }

  get isNotConfigured(): boolean {
    return this.code === AppActorError.codeNotConfigured;
  }

  get isNetwork(): boolean {
    return this.code === AppActorError.codeNetwork;
  }

  get isServer(): boolean {
    return this.code === AppActorError.codeServer;
  }

  get isInvalidOffer(): boolean {
    return this.code === AppActorError.codeInvalidOffer;
  }

  get isPurchaseIneligible(): boolean {
    return this.code === AppActorError.codePurchaseIneligible;
  }

  get isPurchaseFailed(): boolean {
    return this.code === AppActorError.codePurchaseFailed;
  }

  get isSignatureVerification(): boolean {
    return this.code === AppActorError.codeSignatureVerification;
  }

  static fromJson(json: JsonObject): AppActorError {
    return new AppActorError({
      code: optionalInteger(json.code, 'code') ?? 0,
      message: optionalString(json.message, 'message') ?? 'Unknown error',
      detail: optionalString(json.detail, 'detail'),
      requestId: optionalString(json.request_id, 'request_id'),
      scope: optionalString(json.scope, 'scope'),
      retryAfterSeconds: optionalNumber(
        json.retry_after_seconds,
        'retry_after_seconds'
      ),
    });
  }
}

export class UnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedError';
  }
}

export class AppActorOptions {
  constructor(public readonly logLevel?: AppActorLogLevel) {}

  toJson(): JsonObject {
    return this.logLevel ? { log_level: this.logLevel } : {};
  }
}

export class AppActorPlatformKeys {
  constructor(
    public readonly ios: string,
    public readonly android: string
  ) {}
}

export class AppActorAsaOptions {
  constructor(
    public readonly autoTrackPurchases = true,
    public readonly trackInSandbox = false,
    public readonly debugMode = false
  ) {}

  toJson(): JsonObject {
    return {
      auto_track_purchases: this.autoTrackPurchases,
      track_in_sandbox: this.trackInSandbox,
      debug_mode: this.debugMode,
    };
  }
}

export class AppActorSdkLogEvent {
  constructor(
    public readonly level: string,
    public readonly message: string,
    public readonly category: string,
    public readonly timestamp: Date | null
  ) {}

  static fromJson(json: JsonObject): AppActorSdkLogEvent {
    const rawTimestamp = optionalString(json.timestamp, 'timestamp');
    const timestamp =
      rawTimestamp != null && !Number.isNaN(Date.parse(rawTimestamp))
        ? new Date(rawTimestamp)
        : null;

    return new AppActorSdkLogEvent(
      optionalString(json.level, 'level') ?? '',
      optionalString(json.message, 'message') ?? '',
      optionalString(json.category, 'category') ?? '',
      timestamp
    );
  }
}

export class AppActorStorefront {
  constructor(
    public readonly store: AppActorStore,
    public readonly countryCode?: string
  ) {}

  static fromJson(json: JsonObject): AppActorStorefront {
    return new AppActorStorefront(
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.country_code, 'country_code')
    );
  }
}

export class AppActorAsaDiagnostics {
  constructor(
    public readonly attributionCompleted: boolean,
    public readonly pendingPurchaseEventCount: number,
    public readonly debugMode: boolean,
    public readonly autoTrackPurchases: boolean,
    public readonly trackInSandbox: boolean
  ) {}

  static fromJson(json: JsonObject): AppActorAsaDiagnostics {
    return new AppActorAsaDiagnostics(
      optionalBoolean(json.attribution_completed, 'attribution_completed') ??
        false,
      optionalInteger(
        json.pending_purchase_event_count,
        'pending_purchase_event_count'
      ) ?? 0,
      optionalBoolean(json.debug_mode, 'debug_mode') ?? false,
      optionalBoolean(json.auto_track_purchases, 'auto_track_purchases') ??
        false,
      optionalBoolean(json.track_in_sandbox, 'track_in_sandbox') ?? false
    );
  }
}

export class AppActorExperimentTarget {
  static readonly typeOffering = 'offering';
  static readonly typeScreen = 'screen';
  static readonly typeRemoteConfig = 'remote_config';

  constructor(
    public readonly type: string,
    public readonly offeringId: string | null = null,
    public readonly screenRevisionId: string | null = null,
    public readonly remoteConfigValueId: string | null = null
  ) {}

  get isOffering(): boolean {
    return this.type === AppActorExperimentTarget.typeOffering;
  }

  get isScreen(): boolean {
    return this.type === AppActorExperimentTarget.typeScreen;
  }

  get isRemoteConfig(): boolean {
    return this.type === AppActorExperimentTarget.typeRemoteConfig;
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorExperimentTarget &&
      appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorExperimentTarget {
    return new AppActorExperimentTarget(
      optionalString(json.type, 'type') ?? '',
      optionalString(json.offering_id, 'offering_id') ?? null,
      optionalString(json.screen_revision_id, 'screen_revision_id') ?? null,
      optionalString(json.remote_config_value_id, 'remote_config_value_id') ??
        null
    );
  }
}

export class AppActorExperimentAssignment {
  constructor(
    public readonly experimentId: string,
    public readonly experimentKey: string,
    public readonly variantId: string,
    public readonly variantKey: string,
    public readonly payload: unknown,
    public readonly valueType: AppActorConfigValueType,
    public readonly assignedAt: string,
    public readonly target: AppActorExperimentTarget | null = null,
    public readonly isHoldout = false,
    public readonly exposureMode: string | null = null,
    public readonly shouldReportExposure = false
  ) {}

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorExperimentAssignment &&
      appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorExperimentAssignment {
    return new AppActorExperimentAssignment(
      optionalString(json.experiment_id, 'experiment_id') ?? '',
      optionalString(json.experiment_key, 'experiment_key') ?? '',
      optionalString(json.variant_id, 'variant_id') ?? '',
      optionalString(json.variant_key, 'variant_key') ?? '',
      json.payload,
      parseConfigValueType(
        optionalString(json.value_type, 'value_type') ?? 'string'
      ),
      optionalString(json.assigned_at, 'assigned_at') ?? '',
      json.target != null
        ? AppActorExperimentTarget.fromJson(
            requireRecord(json.target, 'target')
          )
        : null,
      optionalBoolean(json.is_holdout, 'is_holdout') ?? false,
      optionalString(json.exposure_mode, 'exposure_mode') ?? null,
      optionalBoolean(json.should_report_exposure, 'should_report_exposure') ??
        false
    );
  }
}

/**
 * A user's standing in one experiment — always returned, also when the user is
 * not in it, so callers never null-check. Use `AppActor.instance.getExperiment`
 * to get one (examples there).
 */
export class AppActorExperiment {
  constructor(
    /** The developer-defined experiment key this was resolved for. */
    public readonly experimentKey: string,
    /** The raw assignment; `null` when the user is not in the experiment (not targeted, not running, …). */
    public readonly assignment: AppActorExperimentAssignment | null
  ) {}

  /** `true` when the user has a variant in this experiment. */
  get isEnrolled(): boolean {
    return this.assignment != null;
  }

  /** The assigned variant's key (e.g. `'control'`), or `null` when not enrolled. */
  get variantKey(): string | null {
    return this.assignment?.variantKey ?? null;
  }

  /** The variant's payload, or `undefined` when not enrolled. */
  get payload(): unknown {
    return this.assignment?.payload;
  }

  /** The experiment target metadata, or `null` when not enrolled or untargeted. */
  get target(): AppActorExperimentTarget | null {
    return this.assignment?.target ?? null;
  }

  /** `true` when the user is in a holdout group for this experiment. */
  get isHoldout(): boolean {
    return this.assignment?.isHoldout ?? false;
  }

  /** The experiment's exposure mode (e.g. `'manual'` or `'auto'`), or `null`. */
  get exposureMode(): string | null {
    return this.assignment?.exposureMode ?? null;
  }

  /** `true` when explicit exposure reporting applies to this assignment. */
  get shouldReportExposure(): boolean {
    return this.assignment?.shouldReportExposure ?? false;
  }

  /** `true` when the user is enrolled in the variant with this key. */
  isVariant(variantKey: string): boolean {
    return this.assignment?.variantKey === variantKey;
  }

  /** The payload as a boolean, or `defaultValue` when not enrolled or not a boolean. */
  boolValue(defaultValue: boolean): boolean {
    return asBoolean(this.payload) ?? defaultValue;
  }

  /** The payload as a string, or `defaultValue` when not enrolled or not a string. */
  stringValue(defaultValue: string): string {
    return asString(this.payload) ?? defaultValue;
  }

  /** The payload as an integer, or `defaultValue` when not enrolled or not a whole number. */
  intValue(defaultValue: number): number {
    return Number.isInteger(this.payload)
      ? (this.payload as number)
      : defaultValue;
  }

  /** The payload as a number, or `defaultValue` when not enrolled or not a finite number. */
  doubleValue(defaultValue: number): number {
    return asNumber(this.payload) ?? defaultValue;
  }

  /** A key of a JSON payload: `experiment.get('title')`. */
  get(key: string): unknown {
    const payload = this.payload;
    return isRecord(payload) && Object.prototype.hasOwnProperty.call(payload, key)
      ? payload[key]
      : undefined;
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorExperiment && appActorModelEquals(this, other)
    );
  }
}

export class AppActorRemoteConfigItem {
  constructor(
    public readonly key: string,
    public readonly value: unknown,
    public readonly valueType: AppActorConfigValueType
  ) {}

  get stringValue(): string | undefined {
    return typeof this.value === 'string' ? this.value : undefined;
  }

  get boolValue(): boolean | undefined {
    return typeof this.value === 'boolean' ? this.value : undefined;
  }

  get numberValue(): number | undefined {
    return typeof this.value === 'number' ? this.value : undefined;
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorRemoteConfigItem &&
      appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorRemoteConfigItem {
    return new AppActorRemoteConfigItem(
      optionalString(json.key, 'key') ?? '',
      json.value,
      parseConfigValueType(
        optionalString(json.value_type, 'value_type') ?? 'string'
      )
    );
  }
}

export class AppActorRemoteConfigs {
  constructor(public readonly items: AppActorRemoteConfigItem[] = []) {}

  get(key: string): AppActorRemoteConfigItem | undefined {
    return this.items.find((item) => item.key === key);
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorRemoteConfigs && appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorRemoteConfigs {
    return new AppActorRemoteConfigs(
      Array.isArray(json.items)
        ? json.items.map((entry) =>
            AppActorRemoteConfigItem.fromJson(requireRecord(entry, 'items[]'))
          )
        : []
    );
  }
}

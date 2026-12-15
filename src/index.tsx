import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { fromByteArray } from 'base64-js';
import { parseAttributionUrl } from './attribution-url';

export const appActorReactNativeVersion = '0.3.7';

type JsonObject = Record<string, unknown>;
type JsonMap<T> = Record<string, T>;
export type AppActorKeyValueInput<T = unknown> =
  | Record<string, T>
  | Iterable<readonly [string, T]>;
type NativeEventEnvelope = {
  name?: string;
  json?: string;
};

export type AppActorEventSubscription = {
  remove: () => void;
};

const METHOD_NAMES = {
  configure: 'configure',
  reset: 'reset',
  getSdkVersion: 'get_sdk_version',
  logIn: 'log_in',
  logOut: 'log_out',
  purchasePackage: 'purchase_package',
  restorePurchases: 'restore_purchases',
  syncPurchases: 'sync_purchases',
  quietSyncPurchases: 'quiet_sync_purchases',
  drainReceiptQueueAndRefreshCustomer:
    'drain_receipt_queue_and_refresh_customer',
  getCustomerInfo: 'get_customer_info',
  getOfferings: 'get_offerings',
  activeEntitlementKeysOffline: 'active_entitlement_keys_offline',
  getRemoteConfigs: 'get_remote_configs',
  getExperimentAssignment: 'get_experiment_assignment',
  setLogLevel: 'set_log_level',
  enableAppleSearchAdsTracking: 'enable_apple_search_ads_tracking',
  presentOfferCodeRedeemSheet: 'present_offer_code_redeem_sheet',
  getAsaDiagnostics: 'get_asa_diagnostics',
  getPendingAsaPurchaseEventCount: 'get_pending_asa_purchase_event_count',
  getAsaFirstInstallOnDevice: 'get_asa_first_install_on_device',
  getAsaFirstInstallOnAccount: 'get_asa_first_install_on_account',
  getAppUserId: 'get_app_user_id',
  getIsAnonymous: 'get_is_anonymous',
  getCachedOfferings: 'get_cached_offerings',
  getCachedRemoteConfigs: 'get_cached_remote_configs',
  getCachedCustomerInfo: 'get_cached_customer_info',
  getRemoteConfig: 'get_remote_config',
  purchaseFromIntent: 'purchase_from_intent',
  enableInstallReferrer: 'enable_install_referrer',
  setFallbackOfferings: 'set_fallback_offerings',
  canMakePurchases: 'can_make_purchases',
  getStorefront: 'get_storefront',
  getStoreCapabilities: 'get_store_capabilities',
  setAttributes: 'set_attributes',
  setAttribute: 'set_attribute',
  unsetAttribute: 'unset_attribute',
  setEmail: 'set_email',
  setDisplayName: 'set_display_name',
  setPhoneNumber: 'set_phone_number',
  setPushToken: 'set_push_token',
  setAdConsent: 'set_ad_consent',
  collectIabTcfConsent: 'collect_iab_tcf_consent',
  collectDeviceIdentifiers: 'collect_device_identifiers',
  setIntegrationIdentifier: 'set_integration_identifier',
  updateAttribution: 'update_attribution',
} as const;

const NATIVE_EVENT_NAME = 'appactor_event';
const APP_ACTOR_SINGLETON_GUARD = Symbol('AppActor.singleton');
const LEGACY_PROFILE_CURRENT_ALIASES = new Set([
  'appVersion',
  'appBuild',
  'sdkVersion',
  'platform',
  'platformFlavor',
  'platformVersion',
  'osVersion',
  'deviceModel',
  'bundleId',
  'locale',
  'timezone',
  'storefrontCountry',
  'ipCountry',
  'localeCountry',
  'attConsentStatus',
  'deviceLocale',
  'userCountry',
  'userCountrySource',
]);

type NativeModuleShape = {
  execute(method: string, payload: string): Promise<string | null>;
};

const nativeModule: NativeModuleShape | undefined =
  NativeModules.AppactorReactNative;
const nativeEmitter = nativeModule
  ? new NativeEventEmitter(nativeModule as never)
  : null;
let debugSdkLogSubscription: { remove(): void } | null = null;

function isRecord(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function compareStrings(left: string, right: string): number {
  return left === right ? 0 : left < right ? -1 : 1;
}

function isoDate(value: Date): string {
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

function byteLength(value: string): number {
  // Count UTF-8 bytes on Hermes versions without TextEncoder. Lone surrogates
  // occupy three bytes as the replacement character.
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asInteger(value: unknown): number | undefined {
  const numberValue = asNumber(value);
  return numberValue == null ? undefined : Math.trunc(numberValue);
}

function ensureRecord(value: unknown): JsonObject {
  return isRecord(value) ? value : {};
}

function requireRecord(value: unknown, fieldName: string): JsonObject {
  if (!isRecord(value)) {
    throw new Error(`${fieldName} must be an object.`);
  }
  return value;
}

function requireString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string.`);
  }
  return value;
}

function optionalString(value: unknown, fieldName: string): string | undefined {
  return value == null ? undefined : requireString(value, fieldName);
}

function requireBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${fieldName} must be a boolean.`);
  }
  return value;
}

function optionalBoolean(
  value: unknown,
  fieldName: string
): boolean | undefined {
  return value == null ? undefined : requireBoolean(value, fieldName);
}

function requireInteger(value: unknown, fieldName: string): number {
  const integerValue = asInteger(value);
  if (integerValue == null) {
    throw new Error(`${fieldName} must be a number.`);
  }
  return integerValue;
}

function optionalInteger(value: unknown, fieldName: string): number | undefined {
  return value == null ? undefined : requireInteger(value, fieldName);
}

function requireNumber(value: unknown, fieldName: string): number {
  const numberValue = asNumber(value);
  if (numberValue == null) {
    throw new Error(`${fieldName} must be a number.`);
  }
  return numberValue;
}

function optionalNumber(value: unknown, fieldName: string): number | undefined {
  return value == null ? undefined : requireNumber(value, fieldName);
}

function optionalStringArray(value: unknown, fieldName: string): string[] {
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

function optionalObjectArray<T>(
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

function mapStringRecord(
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

function isIterable(value: unknown): value is Iterable<unknown> {
  return (
    value != null &&
    typeof (value as { [Symbol.iterator]?: unknown })[Symbol.iterator] ===
      'function'
  );
}

function ensureNativeModule(): NativeModuleShape {
  if (!nativeModule) {
    throw new AppActorError({
      code: AppActorError.codeNativeBridge,
      message: 'AppActor native module is not linked.',
      detail:
        'Make sure the iOS pod and Android package are installed and the app was rebuilt.',
    });
  }
  return nativeModule;
}

function parseNativeEnvelope(payload: string | null): JsonObject {
  if (payload == null) {
    throw new AppActorError({
      code: AppActorError.codeNullResponse,
      message: 'Null response from native',
    });
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(payload);
  } catch (error) {
    throw new AppActorError({
      code: AppActorError.codeInvalidJson,
      message: 'Invalid JSON from native',
      detail: error instanceof Error ? error.message : String(error),
    });
  }

  if (!isRecord(decoded)) {
    throw new AppActorError({
      code: AppActorError.codeInvalidJson,
      message: 'Invalid JSON envelope from native',
    });
  }

  if (isRecord(decoded.error)) {
    throw AppActorError.fromJson(decoded.error);
  }

  const success = decoded.success;
  if (isRecord(success)) {
    return success;
  }

  return { value: success };
}

function normalizeBridgeFailure(error: unknown): AppActorError {
  if (error instanceof AppActorError) {
    return error;
  }

  const raw = ensureRecord(error);
  const message =
    asString(raw.message) ??
    (error instanceof Error ? error.message : 'Native bridge call failed');
  const detailParts = [
    asString(raw.code),
    asString(raw.userInfo ? ensureRecord(raw.userInfo).NSLocalizedFailureReason : undefined),
    error instanceof Error ? error.name : undefined,
  ].filter(Boolean);

  return new AppActorError({
    code: AppActorError.codeNativeBridge,
    message,
    detail: detailParts.join(', '),
  });
}

async function execute(
  method: string,
  params?: JsonObject
): Promise<JsonObject> {
  const module = ensureNativeModule();
  const payload = params ? JSON.stringify(params) : '{}';

  try {
    const result = await module.execute(method, payload);
    return parseNativeEnvelope(result);
  } catch (error) {
    throw normalizeBridgeFailure(error);
  }
}

/**
 * Detects the "native returned no cached value" envelope for the cached
 * getters. When there is no cache, native returns `AppActorPluginResult.nullData`
 * (`{"success": null}`), which `parseNativeEnvelope` maps to `{ value: null }`.
 * A real cached payload always carries its DTO's guaranteed-present keys, so a
 * cache hit is detected by the presence of any of those keys rather than by a
 * single optional field (which may be omitted by the iOS encoder's
 * `encodeIfPresent`).
 *
 * Returns the response when a cached value is present, or `null` on a cache miss.
 */
function unwrapCachedResponse(
  response: JsonObject,
  presentKeys: readonly string[]
): JsonObject | null {
  const hasValue = response.value != null;
  const hasPresentKey = presentKeys.some((key) => key in response);
  if (!hasValue && !hasPresentKey) {
    return null;
  }
  return response;
}

function normalizePlacement(placement?: string | null): string | undefined {
  if (placement == null) {
    return undefined;
  }

  const normalized = placement.trim();
  if (normalized.length === 0 || normalized.length > 255) {
    return undefined;
  }

  return normalized;
}

function normalizePackageLookupKey(
  lookupKey?: string | null
): string | undefined {
  if (typeof lookupKey !== 'string') {
    return undefined;
  }

  const normalized = lookupKey.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function validateCustomKey(key: string): void {
  if (!key) {
    throw new Error('Attribute key cannot be empty.');
  }
  if (key.length > 64) {
    throw new Error('Attribute keys can contain at most 64 characters.');
  }
  if (!/^[A-Za-z0-9_.:-]+$/.test(key)) {
    throw new Error(
      'Attribute keys may only contain letters, numbers, underscore, dot, colon, or dash.'
    );
  }
  if (key.startsWith('$')) {
    throw new Error('Custom attribute keys cannot start with "$".');
  }
  if (key.toLowerCase().startsWith('appactor.')) {
    throw new Error('Custom attribute keys cannot start with "appactor.".');
  }
  if (key.toLowerCase().startsWith('integration.')) {
    throw new Error(
      'Integration identifiers must use setIntegrationIdentifier().'
    );
  }
  if (LEGACY_PROFILE_CURRENT_ALIASES.has(key)) {
    throw new Error(
      'Profile context fields are reserved for AppActor automatic profile context.'
    );
  }
}

export type AppActorAdConsent = {
  /** Google DMA consent for sending user data for advertising. */
  adUserData?: boolean | null | undefined;
  /** Google DMA consent for personalized advertising. */
  adPersonalization?: boolean | null | undefined;
  /** IAB TCF string, 1–1024 UTF-8 bytes without whitespace. */
  tcString?: string | null | undefined;
};

function adConsentPayload(options?: AppActorAdConsent | null): JsonObject | null {
  if (options == null) return null;
  if (!isRecord(options)) throw new TypeError('Expected an ad consent object.');
  const { adUserData, adPersonalization, tcString } = options;
  if (adUserData != null && typeof adUserData !== 'boolean') {
    throw new TypeError('adUserData must be a boolean.');
  }
  if (adPersonalization != null && typeof adPersonalization !== 'boolean') {
    throw new TypeError('adPersonalization must be a boolean.');
  }
  if (tcString != null) {
    if (typeof tcString !== 'string') throw new TypeError('tcString must be a string.');
    // Include Foundation's zero-width space and Kotlin's ASCII separators.
    if (
      !tcString ||
      tcString.length > 1024 ||
      /[\s\u0085\u200b]/.test(tcString) ||
      Array.from(tcString).some((char) => char >= '\u001c' && char <= '\u001f') ||
      byteLength(tcString) > 1024
    ) {
      throw new Error('tcString must be 1–1024 UTF-8 bytes without whitespace.');
    }
  }
  if (adUserData == null && adPersonalization == null && tcString == null) return null;
  return {
    ...(adUserData != null ? { ad_user_data: adUserData } : {}),
    ...(adPersonalization != null ? { ad_personalization: adPersonalization } : {}),
    ...(tcString != null ? { tc_string: tcString } : {}),
  };
}

function validateEmail(email: string): void {
  if (!email || email.trim() !== email) {
    throw new Error('Email must not be empty or padded with whitespace.');
  }
  if (
    byteLength(email) > 320 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new Error('Email must be valid.');
  }
}

function validatePhoneNumber(phoneNumber: string): void {
  if (!phoneNumber || phoneNumber.trim() !== phoneNumber) {
    throw new Error(
      'Phone number must not be empty or padded with whitespace.'
    );
  }
  const digitCount = (phoneNumber.match(/\d/g) ?? []).length;
  if (
    byteLength(phoneNumber) > 64 ||
    digitCount < 3 ||
    !/^[+0-9().\-\s]+$/.test(phoneNumber)
  ) {
    throw new Error('Phone number must be valid.');
  }
}

function validateIntegrationIdentifierType(type: string): void {
  if (typeof type !== 'string') {
    throw new AppActorError({
      code: AppActorError.codeValidation,
      message: 'Integration identifier type must be a string.',
    });
  }
  if (!type || type.trim() !== type) {
    throw new Error(
      'Integration identifier type must not be empty or padded with whitespace.'
    );
  }
  if (type.length > 64) {
    throw new Error(
      'Integration identifier type can contain at most 64 characters.'
    );
  }
  if (!/^[A-Za-z0-9_.:-]+$/.test(type)) {
    throw new Error(
      'Integration identifier type may only contain letters, numbers, underscore, dot, colon, or dash.'
    );
  }
  if (type.startsWith('$')) {
    throw new Error('Integration identifier type cannot start with "$".');
  }
  if (type.toLowerCase().startsWith('appactor.')) {
    throw new Error(
      'Integration identifier type cannot start with "appactor.".'
    );
  }
}

function validateIntegrationIdentifierValue(value: string): void {
  if (typeof value !== 'string') {
    throw new AppActorError({
      code: AppActorError.codeValidation,
      message: 'Integration identifier value must be a string.',
    });
  }
  if (!value || value.trim() !== value) {
    throw new Error(
      'Integration identifier value must not be empty or padded with whitespace.'
    );
  }
  if (byteLength(value) > 1024) {
    throw new Error('Integration identifier value must be at most 1024 bytes.');
  }
}

function validateAttributionProvider(provider?: string | null): void {
  if (provider == null) {
    return;
  }
  if (!provider || provider.trim() !== provider) {
    throw new Error(
      'Attribution provider must not be empty or padded with whitespace.'
    );
  }
  if (byteLength(provider) > 64) {
    throw new Error('Attribution provider must be at most 64 bytes.');
  }
}

function validateAttributionString(
  field: string,
  value?: string | null
): void {
  if (value == null) {
    return;
  }
  if (!value || value.trim() !== value) {
    throw new Error(
      `Attribution field "${field}" must not be empty or padded with whitespace.`
    );
  }
  if (byteLength(value) > 1024) {
    throw new Error(
      `Attribution field "${field}" must be at most 1024 bytes.`
    );
  }
}

function validateMetadataKey(key: string): string {
  validateCustomKey(key);
  return key;
}

function entriesFromInput<T>(
  input: AppActorKeyValueInput<T>,
  name: string
): Array<readonly [string, T]> {
  if (isIterable(input)) {
    const normalized: Array<readonly [string, T]> = [];
    let index = 0;
    for (const entry of input) {
      if (!Array.isArray(entry) || entry.length !== 2) {
        throw new Error(
          `${name}[${index}] must be a [key, value] entry tuple.`
        );
      }
      const [key, value] = entry;
      if (typeof key !== 'string') {
        throw new Error(`${name}[${index}] key must be a string.`);
      }
      normalized.push([key, value as T]);
      index += 1;
    }

    return normalized;
  }

  if (isRecord(input)) {
    return Object.entries(input);
  }

  throw new Error(
    `${name} must be an object or iterable of [key, value] entries.`
  );
}

function normalizeAttributeValue(
  value: unknown,
  name = 'value'
): unknown {
  if (value instanceof AppActorAttributeValue) {
    return value.toJson();
  }
  if (value == null) {
    throw new Error(`${name} cannot be null.`);
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`${name} numbers must be finite.`);
    }
    return value;
  }
  if (value instanceof Date) {
    return { value: isoDate(value), valueType: 'date' };
  }
  const listValue = Array.isArray(value)
    ? value
    : isIterable(value)
      ? Array.from(value)
      : null;
  if (listValue) {
    if (listValue.length > 20) {
      throw new Error(`${name} lists can contain at most 20 items.`);
    }
    if (listValue.every((item) => typeof item === 'string')) {
      return listValue;
    }
    if (
      listValue.every(
        (item) => typeof item === 'number' && Number.isFinite(item)
      )
    ) {
      return listValue;
    }
    if (listValue.every((item) => typeof item === 'boolean')) {
      return listValue;
    }
    throw new Error(
      `${name} lists must contain only strings, finite numbers, or booleans.`
    );
  }
  throw new Error(
    `${name} must be a string, number, boolean, Date, AppActorAttributeValue, or a flat primitive list.`
  );
}

function normalizeAttributes(
  attributes: AppActorKeyValueInput
): JsonObject {
  return Object.fromEntries(
    entriesFromInput(attributes, 'attributes').map(([key, value]) => {
      validateCustomKey(key);
      return [key, normalizeAttributeValue(value, `attributes[${key}]`)];
    })
  );
}

function normalizeMetadata(metadata: AppActorKeyValueInput): JsonObject {
  return Object.fromEntries(
    entriesFromInput(metadata, 'metadata').map(([key, value]) => [
      validateMetadataKey(key),
      normalizeAttributeValue(value, `metadata[${key}]`),
    ])
  );
}

export type AppActorApiKey = string | AppActorPlatformKeys | {
  apple?: string;
  google?: string;
};

function resolveApiKey(apiKey: AppActorApiKey): string {
  if (typeof apiKey === 'string') return apiKey;
  if (!isRecord(apiKey)) {
    throw new Error('Expected a string or AppActorPlatformKeys.');
  }

  const platform = Platform.OS;
  if (platform !== 'ios' && platform !== 'android') {
    throw new UnsupportedError('AppActorPlatformKeys is only supported on iOS and Android.');
  }
  const keys: Record<string, unknown> = apiKey;
  const key = platform === 'ios' ? keys.ios ?? keys.apple : keys.android ?? keys.google;
  if (typeof key !== 'string' || !key.trim()) {
    throw new Error(`Missing API key for ${platform}.`);
  }
  return key;
}

function decodeEventPayload(payload?: string | null): JsonObject | null {
  if (!payload) {
    return null;
  }
  try {
    const parsed = JSON.parse(payload);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isDevelopmentRuntime(): boolean {
  return typeof __DEV__ === 'boolean' ? __DEV__ : false;
}

function maybeLogSdkEventInDebug(event: NativeEventEnvelope): void {
  if (!isDevelopmentRuntime() || event.name !== 'sdk_log') {
    return;
  }
  const payload = decodeEventPayload(event.json);
  if (!payload) {
    return;
  }
  const level = (asString(payload.level) ?? 'info').toUpperCase();
  const category = asString(payload.category) ?? '';
  const message = asString(payload.message) ?? '';
  const logger =
    typeof console.debug === 'function' ? console.debug : console.log;
  logger(`[AppActor/${level}] ${category}: ${message}`);
}

function ensureDebugSdkLogSubscription(): void {
  if (!nativeEmitter || debugSdkLogSubscription != null || !isDevelopmentRuntime()) {
    return;
  }
  debugSdkLogSubscription = nativeEmitter.addListener(
    NATIVE_EVENT_NAME,
    maybeLogSdkEventInDebug
  );
}

function resetDebugSdkLogSubscription(): void {
  debugSdkLogSubscription?.remove();
  debugSdkLogSubscription = null;
}

/*
 * iOS purchase intents. The native plugin turns off the iOS SDK's auto-purchase and emits each
 * intent once, so this module listens from import, before configure() can run (which also keeps
 * the native module sending events), and holds an intent until an onPurchaseIntent listener
 * exists. The hold lives in this JS context only; its limits mirror the native intent store.
 */
const PURCHASE_INTENT_EVENT_NAME = 'purchase_intent_received';
const INTENT_LIFETIME_MS = 5 * 60 * 1000;
const MAX_HELD_INTENTS = 10;
type ReceivedPurchaseIntent = { payload: JsonObject; receivedAt: number };
const purchaseIntentListeners = new Set<(payload: JsonObject) => void>();
let heldPurchaseIntents: ReceivedPurchaseIntent[] = [];
let purchaseIntentResetsInFlight = 0;

function receivePurchaseIntent(intent: ReceivedPurchaseIntent): void {
  if (
    purchaseIntentResetsInFlight > 0 ||
    Date.now() - intent.receivedAt > INTENT_LIFETIME_MS
  ) {
    return;
  }
  if (purchaseIntentListeners.size === 0) {
    heldPurchaseIntents = [...heldPurchaseIntents, intent].slice(
      -MAX_HELD_INTENTS
    );
    return;
  }
  for (const listener of Array.from(purchaseIntentListeners)) {
    try {
      listener(intent.payload);
    } catch (error) {
      // Reaches the app's error handler like a throw from any other stream's listener, without
      // keeping the intent from the other listeners.
      setTimeout(() => {
        throw error;
      }, 0);
    }
  }
}

function releaseHeldPurchaseIntents(): void {
  const held = heldPurchaseIntents;
  heldPurchaseIntents = [];
  held.forEach(receivePurchaseIntent);
}

function subscribeToPurchaseIntents(
  listener: (payload: JsonObject) => void
): AppActorEventSubscription {
  purchaseIntentListeners.add(listener);
  if (heldPurchaseIntents.length > 0) {
    // Once the caller holds its subscription, as with an intent that arrives live.
    void Promise.resolve().then(releaseHeldPurchaseIntents);
  }
  return {
    remove: () => {
      purchaseIntentListeners.delete(listener);
    },
  };
}

function addNativePayloadListener(
  emitter: NativeEventEmitter,
  eventName: string,
  onPayload: (payload: JsonObject) => void
): { remove(): void } {
  return emitter.addListener(NATIVE_EVENT_NAME, (event: NativeEventEnvelope) => {
    if (event?.name !== eventName) {
      return;
    }
    const payload = decodeEventPayload(event.json);
    if (payload) {
      onPayload(payload);
    }
  });
}

if (nativeEmitter) {
  addNativePayloadListener(nativeEmitter, PURCHASE_INTENT_EVENT_NAME, (payload) =>
    receivePurchaseIntent({ payload, receivedAt: Date.now() })
  );
}

function mapValues<T>(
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

function mapListValues<T>(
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

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item, index) => requireString(item, `[${index}]`));
}

function mapStringLists(value: unknown): JsonMap<string[]> {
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

function parseStore(value: unknown): AppActorStore {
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

function parsePackageType(value: unknown): AppActorPackageType {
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

function parseProductType(value: unknown): AppActorProductType {
  return fromEnumValue(
    Object.values(AppActorProductType),
    value,
    AppActorProductType.Unknown,
    {
      nonConsumable: AppActorProductType.NonConsumable,
    }
  );
}

function parseOwnershipType(value: unknown): AppActorOwnershipType {
  return fromEnumValue(
    Object.values(AppActorOwnershipType),
    value,
    AppActorOwnershipType.Unknown,
    {
      familyShared: AppActorOwnershipType.FamilyShared,
    }
  );
}

function parsePeriodType(value: unknown): AppActorPeriodType {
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

function parseSubscriptionStatus(value: unknown): AppActorSubscriptionStatus {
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

function parseCancellationReason(value: unknown): AppActorCancellationReason {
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

function parseStoreCapability(value: unknown): AppActorStoreCapability | null {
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

function parsePurchaseStatus(value: unknown): AppActorPurchaseStatus {
  if (value === 'success') {
    return AppActorPurchaseStatus.Purchased;
  }
  return fromEnumValue(
    Object.values(AppActorPurchaseStatus),
    value,
    AppActorPurchaseStatus.Unknown
  );
}

function parseVerificationResult(value: unknown): AppActorVerificationResult {
  return fromEnumValue(
    Object.values(AppActorVerificationResult),
    value,
    AppActorVerificationResult.NotRequested
  );
}

function parseSubscriptionPeriodUnit(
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

function parseSubscriptionOfferType(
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

function parseOfferPaymentMode(value: unknown): AppActorOfferPaymentMode {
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

function parseRecurrenceMode(value: unknown): AppActorRecurrenceMode {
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

export class AppActorAttributeValue {
  private constructor(
    public readonly value: unknown,
    public readonly valueType?: string
  ) {}

  static string(value: string): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static number(value: number): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static boolean(value: boolean): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static stringList(value: string[]): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static numberList(value: number[]): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static boolList(value: boolean[]): AppActorAttributeValue {
    return new AppActorAttributeValue(value);
  }

  static dateTime(value: Date): AppActorAttributeValue {
    return new AppActorAttributeValue(isoDate(value), 'date');
  }

  toJson(): unknown {
    if (this.valueType) {
      return { value: this.value, valueType: this.valueType };
    }
    return normalizeAttributeValue(this.value);
  }
}

export interface AppActorAttributionOptions {
  provider: AppActorAttributionProvider;
  providerOverride?: string;
  status?: AppActorAttributionStatus;
  providerName?: string;
  campaignId?: string;
  campaignName?: string;
  adGroupId?: string;
  adGroupName?: string;
  adId?: string;
  adName?: string;
  creativeId?: string;
  creativeName?: string;
  keywordId?: string;
  keyword?: string;
  network?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  adGroup?: string;
  ad?: string;
  creative?: string;
  clickId?: string;
  attributedAt?: Date;
  metadata?: AppActorKeyValueInput;
}

export class AppActorAttribution {
  readonly provider: AppActorAttributionProvider;
  readonly providerOverride?: string;
  readonly status?: AppActorAttributionStatus;
  readonly providerName?: string;
  readonly campaignId?: string;
  readonly campaignName?: string;
  readonly adGroupId?: string;
  readonly adGroupName?: string;
  readonly adId?: string;
  readonly adName?: string;
  readonly creativeId?: string;
  readonly creativeName?: string;
  readonly keywordId?: string;
  readonly keyword?: string;
  readonly network?: string;
  readonly source?: string;
  readonly medium?: string;
  readonly campaign?: string;
  readonly adGroup?: string;
  readonly ad?: string;
  readonly creative?: string;
  readonly clickId?: string;
  readonly attributedAt?: Date;
  readonly metadata: AppActorKeyValueInput;

  constructor(options: AppActorAttributionOptions) {
    this.provider = options.provider;
    this.providerOverride = asString(options.providerOverride);
    this.status = options.status;
    this.providerName = asString(options.providerName);
    this.campaignId = asString(options.campaignId);
    this.campaignName = asString(options.campaignName);
    this.adGroupId = asString(options.adGroupId);
    this.adGroupName = asString(options.adGroupName);
    this.adId = asString(options.adId);
    this.adName = asString(options.adName);
    this.creativeId = asString(options.creativeId);
    this.creativeName = asString(options.creativeName);
    this.keywordId = asString(options.keywordId);
    this.keyword = asString(options.keyword);
    this.network = asString(options.network);
    this.source = asString(options.source);
    this.medium = asString(options.medium);
    this.campaign = asString(options.campaign);
    this.adGroup = asString(options.adGroup);
    this.ad = asString(options.ad);
    this.creative = asString(options.creative);
    this.clickId = asString(options.clickId);
    this.attributedAt =
      options.attributedAt instanceof Date ? options.attributedAt : undefined;
    this.metadata = options.metadata ?? {};
  }

  static customProvider(
    provider: string,
    options: Omit<
      AppActorAttributionOptions,
      'provider' | 'providerOverride'
    > = {}
  ): AppActorAttribution {
    return new AppActorAttribution({
      provider: AppActorAttributionProvider.Custom,
      providerOverride: provider,
      ...options,
    });
  }

  toJson(): JsonObject {
    validateAttributionProvider(this.providerOverride);
    validateAttributionString('provider_name', this.providerName);
    validateAttributionString('campaign_id', this.campaignId);
    validateAttributionString('campaign_name', this.campaignName);
    validateAttributionString('ad_group_id', this.adGroupId);
    validateAttributionString('ad_group_name', this.adGroupName);
    validateAttributionString('ad_id', this.adId);
    validateAttributionString('ad_name', this.adName);
    validateAttributionString('creative_id', this.creativeId);
    validateAttributionString('creative_name', this.creativeName);
    validateAttributionString('keyword_id', this.keywordId);
    validateAttributionString('keyword', this.keyword);
    validateAttributionString('network', this.network);
    validateAttributionString('source', this.source);
    validateAttributionString('medium', this.medium);
    validateAttributionString('campaign', this.campaign);
    validateAttributionString('ad_group', this.adGroup);
    validateAttributionString('ad', this.ad);
    validateAttributionString('creative', this.creative);
    validateAttributionString('click_id', this.clickId);

    const metadata = normalizeMetadata(this.metadata);

    return {
      provider: this.providerOverride ?? this.provider,
      ...(this.status ? { status: this.status } : {}),
      ...(this.providerName ? { provider_name: this.providerName } : {}),
      ...(this.campaignId ? { campaign_id: this.campaignId } : {}),
      ...(this.campaignName ? { campaign_name: this.campaignName } : {}),
      ...(this.adGroupId ? { ad_group_id: this.adGroupId } : {}),
      ...(this.adGroupName ? { ad_group_name: this.adGroupName } : {}),
      ...(this.adId ? { ad_id: this.adId } : {}),
      ...(this.adName ? { ad_name: this.adName } : {}),
      ...(this.creativeId ? { creative_id: this.creativeId } : {}),
      ...(this.creativeName ? { creative_name: this.creativeName } : {}),
      ...(this.keywordId ? { keyword_id: this.keywordId } : {}),
      ...(this.keyword ? { keyword: this.keyword } : {}),
      ...(this.network ? { network: this.network } : {}),
      ...(this.source ? { source: this.source } : {}),
      ...(this.medium ? { medium: this.medium } : {}),
      ...(this.campaign ? { campaign: this.campaign } : {}),
      ...(this.adGroup ? { ad_group: this.adGroup } : {}),
      ...(this.ad ? { ad: this.ad } : {}),
      ...(this.creative ? { creative: this.creative } : {}),
      ...(this.clickId ? { click_id: this.clickId } : {}),
      ...(this.attributedAt
        ? { attributed_at: isoDate(this.attributedAt) }
        : {}),
      ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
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

export class AppActorReceiptPipelineEvent {
  static readonly typePostedOk = 'posted_ok';
  static readonly typeRetryScheduled = 'retry_scheduled';
  static readonly typePermanentlyRejected = 'permanently_rejected';
  static readonly typeDeadLettered = 'dead_lettered';
  static readonly typeDuplicateSkipped = 'duplicate_skipped';

  constructor(
    public readonly type: string,
    public readonly transactionId: string | undefined,
    public readonly productId: string,
    public readonly appUserId: string,
    public readonly retryCount?: number,
    public readonly nextAttemptAt?: string,
    public readonly errorCode?: string,
    public readonly key?: string
  ) {}

  get isPostedOk(): boolean {
    return this.type === AppActorReceiptPipelineEvent.typePostedOk;
  }

  get isRetryScheduled(): boolean {
    return this.type === AppActorReceiptPipelineEvent.typeRetryScheduled;
  }

  get isPermanentlyRejected(): boolean {
    return this.type === AppActorReceiptPipelineEvent.typePermanentlyRejected;
  }

  get isDeadLettered(): boolean {
    return this.type === AppActorReceiptPipelineEvent.typeDeadLettered;
  }

  get isDuplicateSkipped(): boolean {
    return this.type === AppActorReceiptPipelineEvent.typeDuplicateSkipped;
  }

  static fromJson(json: JsonObject): AppActorReceiptPipelineEvent {
    return new AppActorReceiptPipelineEvent(
      optionalString(json.type, 'type') ?? '',
      optionalString(json.transaction_id, 'transaction_id'),
      optionalString(json.product_id, 'product_id') ?? '',
      optionalString(json.app_user_id, 'app_user_id') ?? '',
      optionalInteger(json.retry_count, 'retry_count'),
      optionalString(json.next_attempt_at, 'next_attempt_at'),
      optionalString(json.error_code, 'error_code'),
      optionalString(json.key, 'key')
    );
  }
}

export class AppActorPurchaseIntent {
  constructor(
    public readonly intentId: string,
    public readonly productId: string,
    public readonly offerId?: string,
    public readonly offerType?: string
  ) {}

  static fromJson(json: JsonObject): AppActorPurchaseIntent {
    return new AppActorPurchaseIntent(
      optionalString(json.intent_id, 'intent_id') ?? '',
      optionalString(json.product_id, 'product_id') ?? '',
      optionalString(json.offer_id, 'offer_id'),
      optionalString(json.offer_type, 'offer_type')
    );
  }
}

export class AppActorTokenBalance {
  constructor(
    public readonly renewable: number,
    public readonly nonRenewable: number,
    public readonly total: number
  ) {}

  static fromJson(json: JsonObject): AppActorTokenBalance {
    return new AppActorTokenBalance(
      optionalInteger(json.renewable, 'renewable') ?? 0,
      optionalInteger(json.non_renewable, 'non_renewable') ?? 0,
      optionalInteger(json.total, 'total') ?? 0
    );
  }
}

export class AppActorEntitlementInfo {
  constructor(
    public readonly identifier: string,
    public readonly isActive: boolean,
    public readonly status?: string,
    public readonly productIdentifier?: string,
    public readonly grantedBy?: string,
    public readonly ownershipType: AppActorOwnershipType = AppActorOwnershipType.Unknown,
    public readonly periodType: AppActorPeriodType = AppActorPeriodType.Normal,
    public readonly willRenew = false,
    public readonly subscriptionStatus?: AppActorSubscriptionStatus,
    public readonly store: AppActorStore = AppActorStore.Unknown,
    public readonly basePlanId?: string,
    public readonly offerId?: string,
    public readonly isSandbox?: boolean,
    public readonly cancellationReason?: AppActorCancellationReason,
    public readonly purchaseDate?: string,
    public readonly startsAt?: string,
    public readonly latestPurchaseDate?: string,
    public readonly originalPurchaseDate?: string,
    public readonly expirationDate?: string,
    public readonly gracePeriodExpiresAt?: string,
    public readonly billingIssueDetectedAt?: string,
    public readonly unsubscribeDetectedAt?: string,
    public readonly renewedAt?: string,
    public readonly activePromotionalOfferType?: string,
    public readonly activePromotionalOfferId?: string
  ) {}

  static fromJson(json: JsonObject): AppActorEntitlementInfo {
    return new AppActorEntitlementInfo(
      optionalString(json.identifier, 'identifier') ?? '',
      optionalBoolean(json.is_active, 'is_active') ?? false,
      optionalString(json.status, 'status'),
      optionalString(json.product_identifier, 'product_identifier'),
      optionalString(json.granted_by, 'granted_by'),
      parseOwnershipType(optionalString(json.ownership_type, 'ownership_type')),
      parsePeriodType(
        optionalString(json.period_type, 'period_type') ??
          AppActorPeriodType.Normal
      ),
      optionalBoolean(json.will_renew, 'will_renew') ?? false,
      json.subscription_status != null
        ? parseSubscriptionStatus(
            requireString(json.subscription_status, 'subscription_status')
          )
        : undefined,
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.base_plan_id, 'base_plan_id'),
      optionalString(json.offer_id, 'offer_id'),
      optionalBoolean(json.is_sandbox, 'is_sandbox'),
      json.cancellation_reason != null
        ? parseCancellationReason(
            requireString(json.cancellation_reason, 'cancellation_reason')
          )
        : undefined,
      optionalString(json.purchase_date, 'purchase_date'),
      optionalString(json.starts_at, 'starts_at'),
      optionalString(json.latest_purchase_date, 'latest_purchase_date'),
      optionalString(json.original_purchase_date, 'original_purchase_date'),
      optionalString(json.expiration_date, 'expiration_date'),
      optionalString(json.grace_period_expires_at, 'grace_period_expires_at'),
      optionalString(
        json.billing_issue_detected_at,
        'billing_issue_detected_at'
      ),
      optionalString(json.unsubscribe_detected_at, 'unsubscribe_detected_at'),
      optionalString(json.renewed_at, 'renewed_at'),
      optionalString(
        json.active_promotional_offer_type,
        'active_promotional_offer_type'
      ),
      optionalString(
        json.active_promotional_offer_id,
        'active_promotional_offer_id'
      )
    );
  }
}

export class AppActorSubscriptionInfo {
  constructor(
    public readonly subscriptionKey: string,
    public readonly productIdentifier: string,
    public readonly store: AppActorStore = AppActorStore.Unknown,
    public readonly basePlanId?: string,
    public readonly offerId?: string,
    public readonly isActive = false,
    public readonly expiresDate?: string,
    public readonly purchaseDate?: string,
    public readonly startsAt?: string,
    public readonly periodType?: AppActorPeriodType,
    public readonly status?: string,
    public readonly autoRenew?: boolean,
    public readonly isSandbox?: boolean,
    public readonly gracePeriodExpiresAt?: string,
    public readonly unsubscribeDetectedAt?: string,
    public readonly cancellationReason?: AppActorCancellationReason,
    public readonly renewedAt?: string,
    public readonly originalTransactionId?: string,
    public readonly latestTransactionId?: string,
    public readonly activePromotionalOfferType?: string,
    public readonly activePromotionalOfferId?: string
  ) {}

  static fromJson(json: JsonObject): AppActorSubscriptionInfo {
    return new AppActorSubscriptionInfo(
      optionalString(json.subscription_key, 'subscription_key') ?? '',
      optionalString(json.product_identifier, 'product_identifier') ?? '',
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.base_plan_id, 'base_plan_id'),
      optionalString(json.offer_id, 'offer_id'),
      optionalBoolean(json.is_active, 'is_active') ?? false,
      optionalString(json.expires_date, 'expires_date'),
      optionalString(json.purchase_date, 'purchase_date'),
      optionalString(json.starts_at, 'starts_at'),
      json.period_type != null
        ? parsePeriodType(requireString(json.period_type, 'period_type'))
        : undefined,
      optionalString(json.status, 'status'),
      optionalBoolean(json.auto_renew, 'auto_renew'),
      optionalBoolean(json.is_sandbox, 'is_sandbox'),
      optionalString(json.grace_period_expires_at, 'grace_period_expires_at'),
      optionalString(json.unsubscribe_detected_at, 'unsubscribe_detected_at'),
      json.cancellation_reason != null
        ? parseCancellationReason(
            requireString(json.cancellation_reason, 'cancellation_reason')
          )
        : undefined,
      optionalString(json.renewed_at, 'renewed_at'),
      optionalString(json.original_transaction_id, 'original_transaction_id'),
      optionalString(json.latest_transaction_id, 'latest_transaction_id'),
      optionalString(
        json.active_promotional_offer_type,
        'active_promotional_offer_type'
      ),
      optionalString(
        json.active_promotional_offer_id,
        'active_promotional_offer_id'
      )
    );
  }
}

export class AppActorNonSubscription {
  constructor(
    public readonly productIdentifier: string,
    public readonly store: AppActorStore = AppActorStore.Unknown,
    public readonly basePlanId?: string,
    public readonly offerId?: string,
    public readonly originalTransactionIdentifier?: string,
    public readonly purchaseDate?: string,
    public readonly storeTransactionIdentifier?: string,
    public readonly isSandbox?: boolean,
    public readonly isConsumable?: boolean,
    public readonly isRefund?: boolean
  ) {}

  static fromJson(json: JsonObject): AppActorNonSubscription {
    return new AppActorNonSubscription(
      optionalString(json.product_identifier, 'product_identifier') ?? '',
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.base_plan_id, 'base_plan_id'),
      optionalString(json.offer_id, 'offer_id'),
      optionalString(
        json.original_transaction_identifier,
        'original_transaction_identifier'
      ),
      optionalString(json.purchase_date, 'purchase_date'),
      optionalString(
        json.store_transaction_identifier,
        'store_transaction_identifier'
      ),
      optionalBoolean(json.is_sandbox, 'is_sandbox'),
      optionalBoolean(json.is_consumable, 'is_consumable'),
      optionalBoolean(json.is_refund, 'is_refund')
    );
  }
}

export class AppActorCustomerInfo {
  constructor(
    public readonly entitlements: JsonMap<AppActorEntitlementInfo> = {},
    public readonly subscriptions: JsonMap<AppActorSubscriptionInfo> = {},
    public readonly nonSubscriptions: JsonMap<AppActorNonSubscription[]> = {},
    public readonly consumableBalances?: JsonMap<number>,
    public readonly tokenBalance?: AppActorTokenBalance,
    public readonly snapshotDate?: string,
    public readonly appUserId?: string,
    public readonly requestId?: string,
    public readonly requestDate?: string,
    public readonly firstSeen?: string,
    public readonly lastSeen?: string,
    public readonly managementUrl?: string,
    public readonly isComputedOffline = false,
    public readonly productEntitlements: JsonMap<string[]> = {},
    public readonly activeEntitlementKeys: Set<string> = new Set(),
    public readonly verification = AppActorVerificationResult.NotRequested
  ) {}

  get activeEntitlements(): JsonMap<AppActorEntitlementInfo> {
    return Object.fromEntries(
      Object.entries(this.entitlements).filter(([, value]) => value.isActive)
    );
  }

  hasActiveEntitlement(key: string): boolean {
    return this.activeEntitlementKeys.has(key);
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorCustomerInfo && appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorCustomerInfo {
    const consumableBalances =
      json.consumable_balances != null
        ? Object.fromEntries(
            Object.entries(
              requireRecord(json.consumable_balances, 'consumable_balances')
            ).map(([key, value]) => [
              key,
              requireInteger(value, `consumable_balances.${key}`),
            ])
          )
        : undefined;

    return new AppActorCustomerInfo(
      mapValues(json.entitlements, AppActorEntitlementInfo.fromJson),
      mapValues(json.subscriptions, AppActorSubscriptionInfo.fromJson),
      mapListValues(json.non_subscriptions, AppActorNonSubscription.fromJson),
      consumableBalances,
      json.token_balance != null
        ? AppActorTokenBalance.fromJson(
            requireRecord(json.token_balance, 'token_balance')
          )
        : undefined,
      optionalString(json.snapshot_date, 'snapshot_date'),
      optionalString(json.app_user_id, 'app_user_id'),
      optionalString(json.request_id, 'request_id'),
      optionalString(json.request_date, 'request_date'),
      optionalString(json.first_seen, 'first_seen'),
      optionalString(json.last_seen, 'last_seen'),
      optionalString(json.management_url, 'management_url'),
      optionalBoolean(json.is_computed_offline, 'is_computed_offline') ?? false,
      mapStringLists(json.product_entitlements),
      new Set(
        optionalStringArray(
          json.active_entitlement_keys,
          'active_entitlement_keys'
        )
      ),
      parseVerificationResult(
        optionalString(json.verification, 'verification')
      )
    );
  }
}

export class AppActorSubscriptionPeriod {
  constructor(
    public readonly value: number,
    public readonly unit: AppActorSubscriptionPeriodUnit
  ) {}

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorSubscriptionPeriod &&
      appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorSubscriptionPeriod {
    return new AppActorSubscriptionPeriod(
      optionalInteger(json.value, 'value') ?? 0,
      parseSubscriptionPeriodUnit(optionalString(json.unit, 'unit'))
    );
  }
}

export class AppActorSubscriptionOffer {
  constructor(
    public readonly id: string | null,
    public readonly type: AppActorSubscriptionOfferType,
    public readonly paymentMode: AppActorOfferPaymentMode,
    public readonly price: number,
    public readonly localizedPriceString: string,
    public readonly period: AppActorSubscriptionPeriod,
    public readonly periodCount: number
  ) {}

  get isFreeTrial(): boolean {
    return this.paymentMode === AppActorOfferPaymentMode.FreeTrial;
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorSubscriptionOffer &&
      appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorSubscriptionOffer {
    return new AppActorSubscriptionOffer(
      optionalString(json.id, 'id') ?? null,
      parseSubscriptionOfferType(optionalString(json.type, 'type')),
      parseOfferPaymentMode(optionalString(json.payment_mode, 'payment_mode')),
      optionalNumber(json.price, 'price') ?? 0,
      optionalString(json.localized_price_string, 'localized_price_string') ??
        '',
      json.period != null
        ? AppActorSubscriptionPeriod.fromJson(
            requireRecord(json.period, 'period')
          )
        : new AppActorSubscriptionPeriod(
            0,
            AppActorSubscriptionPeriodUnit.Unknown
          ),
      optionalInteger(json.period_count, 'period_count') ?? 1
    );
  }
}

export class AppActorPricingPhase {
  constructor(
    public readonly billingPeriod: string | null = null,
    public readonly formattedPrice: string | null = null,
    public readonly priceAmountMicros: number | null = null,
    public readonly currencyCode: string | null = null,
    public readonly billingCycleCount: number | null = null,
    public readonly recurrenceMode: AppActorRecurrenceMode | null = null,
    public readonly period: AppActorSubscriptionPeriod | null = null,
    public readonly isFreeTrial = false,
    public readonly paymentMode: AppActorOfferPaymentMode | null = null
  ) {}

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorPricingPhase && appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorPricingPhase {
    const rawRecurrenceMode = optionalString(
      json.recurrence_mode,
      'recurrence_mode'
    );
    const rawPaymentMode = optionalString(json.payment_mode, 'payment_mode');
    const parsedPaymentMode =
      rawPaymentMode != null ? parseOfferPaymentMode(rawPaymentMode) : null;
    const explicitIsFreeTrial = optionalBoolean(
      json.is_free_trial,
      'is_free_trial'
    );
    const isFreeTrial =
      explicitIsFreeTrial ??
      parsedPaymentMode === AppActorOfferPaymentMode.FreeTrial;

    return new AppActorPricingPhase(
      optionalString(json.billing_period, 'billing_period') ?? null,
      optionalString(json.formatted_price, 'formatted_price') ?? null,
      optionalInteger(json.price_amount_micros, 'price_amount_micros') ?? null,
      optionalString(json.currency_code, 'currency_code') ?? null,
      optionalInteger(json.billing_cycle_count, 'billing_cycle_count') ?? null,
      rawRecurrenceMode != null ? parseRecurrenceMode(rawRecurrenceMode) : null,
      json.period != null
        ? AppActorSubscriptionPeriod.fromJson(
            requireRecord(json.period, 'period')
          )
        : null,
      isFreeTrial,
      parsedPaymentMode
    );
  }
}

export class AppActorPackage {
  /**
   * The developer-defined lookup key of this package (trimmed; `undefined`
   * when absent or blank). Never falls back to `id`, `packageType`, or
   * `productId`.
   */
  public readonly lookupKey?: string;

  constructor(
    public readonly id: string,
    public readonly packageType: AppActorPackageType,
    public readonly productId: string,
    public readonly storeProductId?: string,
    public readonly productType = AppActorProductType.Unknown,
    public readonly store = AppActorStore.Unknown,
    public readonly basePlanId?: string,
    public readonly offerId?: string,
    public readonly localizedPriceString?: string,
    public readonly priceAmountMicros?: number,
    public readonly price?: number,
    public readonly currencyCode?: string,
    public readonly displayName?: string,
    public readonly productName?: string,
    public readonly productDescription?: string,
    public readonly metadata?: Record<string, string>,
    public readonly tokenAmount?: number,
    public readonly position?: number,
    public readonly serverId?: string,
    public readonly offeringId?: string,
    lookupKey?: string,
    public readonly subscriptionGroupId: string | null = null,
    public readonly subscriptionPeriod: AppActorSubscriptionPeriod | null = null,
    public readonly introductoryOffer: AppActorSubscriptionOffer | null = null,
    public readonly isEligibleForIntroOffer = false,
    public readonly promotionalOffers: readonly AppActorSubscriptionOffer[] = [],
    public readonly pricingPhases: readonly AppActorPricingPhase[] = []
  ) {
    this.lookupKey = normalizePackageLookupKey(lookupKey);
  }

  /**
   * Returns `true` when this package offers an eligible free trial — either an
   * eligible `FreeTrial` introductory offer or a free-trial pricing phase
   * (Google Play only returns phases the user is eligible for).
   */
  get hasFreeTrial(): boolean {
    if (
      this.isEligibleForIntroOffer &&
      this.introductoryOffer?.paymentMode === AppActorOfferPaymentMode.FreeTrial
    ) {
      return true;
    }
    return this.pricingPhases.some(
      (phase) =>
        phase.isFreeTrial ||
        phase.paymentMode === AppActorOfferPaymentMode.FreeTrial
    );
  }

  toPurchaseParams(): JsonObject {
    return {
      package_id: this.id,
      ...(this.storeProductId != null
        ? { store_product_id: this.storeProductId }
        : {}),
      product_id: this.productId,
      product_type: this.productType,
      store: this.store,
      ...(this.basePlanId != null ? { base_plan_id: this.basePlanId } : {}),
      ...(this.offerId != null ? { offer_id: this.offerId } : {}),
      ...(this.offeringId != null ? { offering_id: this.offeringId } : {}),
    };
  }

  toJson(): JsonObject {
    return this.toPurchaseParams();
  }

  equals(other: unknown): boolean {
    return other instanceof AppActorPackage && appActorModelEquals(this, other);
  }

  static fromJson(json: JsonObject): AppActorPackage {
    return new AppActorPackage(
      optionalString(json.id, 'id') ?? '',
      parsePackageType(optionalString(json.package_type, 'package_type')),
      optionalString(json.product_id, 'product_id') ?? '',
      optionalString(json.store_product_id, 'store_product_id'),
      parseProductType(optionalString(json.product_type, 'product_type')),
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.base_plan_id, 'base_plan_id'),
      optionalString(json.offer_id, 'offer_id'),
      optionalString(json.localized_price_string, 'localized_price_string'),
      optionalInteger(json.price_amount_micros, 'price_amount_micros'),
      optionalNumber(json.price, 'price'),
      optionalString(json.currency_code, 'currency_code'),
      optionalString(json.display_name, 'display_name'),
      optionalString(json.product_name, 'product_name'),
      optionalString(json.product_description, 'product_description'),
      mapStringRecord(json.metadata, 'metadata'),
      optionalInteger(json.token_amount, 'token_amount'),
      optionalInteger(json.position, 'position'),
      optionalString(json.server_id, 'server_id'),
      optionalString(json.offering_id, 'offering_id'),
      optionalString(json.lookup_key, 'lookup_key'),
      optionalString(json.subscription_group_id, 'subscription_group_id') ??
        null,
      json.subscription_period != null
        ? AppActorSubscriptionPeriod.fromJson(
            requireRecord(json.subscription_period, 'subscription_period')
          )
        : null,
      json.introductory_offer != null
        ? AppActorSubscriptionOffer.fromJson(
            requireRecord(json.introductory_offer, 'introductory_offer')
          )
        : null,
      optionalBoolean(
        json.is_eligible_for_intro_offer,
        'is_eligible_for_intro_offer'
      ) ?? false,
      optionalObjectArray(
        json.promotional_offers,
        'promotional_offers',
        AppActorSubscriptionOffer.fromJson
      ),
      optionalObjectArray(
        json.pricing_phases,
        'pricing_phases',
        AppActorPricingPhase.fromJson
      )
    );
  }
}

export class AppActorOffering {
  constructor(
    public readonly id: string,
    public readonly displayName: string,
    public readonly isCurrent = false,
    public readonly lookupKey?: string,
    public readonly metadata?: Record<string, string>,
    public readonly packages: AppActorPackage[] = []
  ) {}

  /**
   * The developer-defined key of this offering — the "lookup key" in the
   * dashboard, e.g. `'onboarding'`. Falls back to `id` when the offering has no key.
   */
  get offeringKey(): string {
    return this.lookupKey ?? this.id;
  }

  package(id: string): AppActorPackage | undefined {
    return this.packages.find((item) => item.id === id);
  }

  packageFor(type: AppActorPackageType): AppActorPackage | undefined {
    return this.packages.find((item) => item.packageType === type);
  }

  /**
   * Returns the package whose `lookupKey` matches `lookupKey` exactly, or
   * `undefined`. Rejects empty, blank, and whitespace-padded keys, and never
   * falls back to `id`, `packageType`, `productId`, or another package.
   */
  packageForLookupKey(lookupKey: string): AppActorPackage | undefined {
    if (
      typeof lookupKey !== 'string' ||
      lookupKey.length === 0 ||
      lookupKey.trim() !== lookupKey
    ) {
      return undefined;
    }
    return this.packages.find((item) => item.lookupKey === lookupKey);
  }

  get weekly(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.Weekly);
  }

  get monthly(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.Monthly);
  }

  get twoMonth(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.TwoMonth);
  }

  get threeMonth(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.ThreeMonth);
  }

  get sixMonth(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.SixMonth);
  }

  get annual(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.Annual);
  }

  get lifetime(): AppActorPackage | undefined {
    return this.packageFor(AppActorPackageType.Lifetime);
  }

  equals(other: unknown): boolean {
    return other instanceof AppActorOffering && appActorModelEquals(this, other);
  }

  static fromJson(json: JsonObject): AppActorOffering {
    return new AppActorOffering(
      optionalString(json.id, 'id') ?? '',
      optionalString(json.display_name, 'display_name') ?? '',
      optionalBoolean(json.is_current, 'is_current') ?? false,
      optionalString(json.lookup_key, 'lookup_key'),
      mapStringRecord(json.metadata, 'metadata'),
      Array.isArray(json.packages)
        ? json.packages.map((entry) =>
            AppActorPackage.fromJson(requireRecord(entry, 'packages[]'))
          )
        : []
    );
  }
}

export class AppActorOfferings {
  constructor(
    public readonly current: AppActorOffering | null = null,
    /**
     * All available offerings keyed by each offering's `offeringKey`
     * (the dashboard `lookupKey` when set, otherwise its backend `id`).
     */
    public readonly all: JsonMap<AppActorOffering> = {},
    public readonly productEntitlements: JsonMap<string[]> = {},
    public readonly verification = AppActorVerificationResult.NotRequested
  ) {}

  /** Every offering as a list: the current one first, then by `offeringKey`. */
  get allOfferings(): AppActorOffering[] {
    return Object.values(this.all).sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      if (a.offeringKey === b.offeringKey) return 0;
      return a.offeringKey < b.offeringKey ? -1 : 1;
    });
  }

  /**
   * Looks up an offering by `offeringKey` (the key in `all`) or backend `id`.
   * Checks `all[keyOrId]` first, then falls back to scanning values for a
   * matching `id` or `offeringKey`.
   */
  offering(keyOrId: string): AppActorOffering | undefined {
    if (Object.prototype.hasOwnProperty.call(this.all, keyOrId)) {
      return this.all[keyOrId];
    }
    return Object.values(this.all).find(
      (item) => item.id === keyOrId || item.offeringKey === keyOrId
    );
  }

  /**
   * Returns the offering with the given `offeringKey`, or `undefined`.
   *
   * ```ts
   * const onboarding = offerings.getOffering('onboarding');
   * ```
   */
  getOffering(offeringKey: string): AppActorOffering | undefined {
    if (Object.prototype.hasOwnProperty.call(this.all, offeringKey)) {
      const direct = this.all[offeringKey];
      if (direct != null && direct.offeringKey === offeringKey) {
        return direct;
      }
    }
    return Object.values(this.all).find(
      (item) => item.offeringKey === offeringKey
    );
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorOfferings && appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorOfferings {
    return new AppActorOfferings(
      json.current != null
        ? AppActorOffering.fromJson(requireRecord(json.current, 'current'))
        : null,
      mapValues(json.all, AppActorOffering.fromJson),
      mapStringLists(json.product_entitlements),
      parseVerificationResult(
        optionalString(json.verification, 'verification')
      )
    );
  }
}

export class AppActorPurchaseInfo {
  constructor(
    public readonly store: AppActorStore,
    public readonly productId?: string,
    public readonly transactionId?: string,
    public readonly originalTransactionId?: string,
    public readonly purchaseDate?: string,
    public readonly isSandbox?: boolean,
    public readonly quantity = 1
  ) {}

  static fromJson(json: JsonObject): AppActorPurchaseInfo {
    return new AppActorPurchaseInfo(
      parseStore(optionalString(json.store, 'store')),
      optionalString(json.product_id, 'product_id'),
      optionalString(json.transaction_id, 'transaction_id'),
      optionalString(json.original_transaction_id, 'original_transaction_id'),
      optionalString(json.purchase_date, 'purchase_date'),
      optionalBoolean(json.is_sandbox, 'is_sandbox'),
      optionalInteger(json.quantity, 'quantity') ?? 1
    );
  }
}

export class AppActorPurchaseResult {
  constructor(
    public readonly status: AppActorPurchaseStatus,
    public readonly customerInfo?: AppActorCustomerInfo,
    public readonly purchaseInfo?: AppActorPurchaseInfo
  ) {}

  get isPurchased(): boolean {
    return this.status === AppActorPurchaseStatus.Purchased;
  }

  get isQueued(): boolean {
    return this.status === AppActorPurchaseStatus.Queued;
  }

  get isCancelled(): boolean {
    return this.status === AppActorPurchaseStatus.Cancelled;
  }

  get isPending(): boolean {
    return this.status === AppActorPurchaseStatus.Pending;
  }

  get isRestored(): boolean {
    return this.status === AppActorPurchaseStatus.Restored;
  }

  equals(other: unknown): boolean {
    return (
      other instanceof AppActorPurchaseResult && appActorModelEquals(this, other)
    );
  }

  static fromJson(json: JsonObject): AppActorPurchaseResult {
    return new AppActorPurchaseResult(
      parsePurchaseStatus(optionalString(json.status, 'status')),
      json.customer_info != null
        ? AppActorCustomerInfo.fromJson(
            requireRecord(json.customer_info, 'customer_info')
          )
        : undefined,
      json.purchase_info != null
        ? AppActorPurchaseInfo.fromJson(
            requireRecord(json.purchase_info, 'purchase_info')
          )
        : undefined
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

export class AppActorDeferredPurchaseEvent {
  constructor(
    public readonly productId: string,
    public readonly customerInfo: AppActorCustomerInfo
  ) {}

  static fromJson(json: JsonObject): AppActorDeferredPurchaseEvent {
    return new AppActorDeferredPurchaseEvent(
      optionalString(json.product_id, 'product_id') ?? '',
      AppActorCustomerInfo.fromJson(
        json.customer_info == null
          ? {}
          : requireRecord(json.customer_info, 'customer_info')
      )
    );
  }
}

class AppActorEventStream<T> {
  constructor(
    private readonly expectedName: string,
    private readonly decoder: (payload: JsonObject) => T
  ) {}

  addListener(listener: (value: T) => void): AppActorEventSubscription {
    if (!nativeEmitter) {
      throw new AppActorError({
        code: AppActorError.codeNativeBridge,
        message: 'AppActor native event emitter is not linked.',
      });
    }

    const receive = (payload: JsonObject) => {
      let decoded: T;
      try {
        decoded = this.decoder(payload);
      } catch (error) {
        if (isDevelopmentRuntime()) {
          const logger =
            typeof console.debug === 'function' ? console.debug : console.log;
          logger(
            `[AppActor] Dropped malformed "${this.expectedName}" event: ` +
              (error instanceof Error ? error.message : String(error))
          );
        }
        return;
      }
      listener(decoded);
    };

    if (this.expectedName === PURCHASE_INTENT_EVENT_NAME) {
      return subscribeToPurchaseIntents(receive);
    }

    const subscription = addNativePayloadListener(
      nativeEmitter,
      this.expectedName,
      receive
    );

    return { remove: () => subscription.remove() };
  }

  listen(listener: (value: T) => void): AppActorEventSubscription {
    return this.addListener(listener);
  }
}

type ConfigureOptions = {
  appUserId?: string;
  options?: AppActorOptions;
};

type PurchasePackageOptions = {
  offeringId?: string;
  oldPurchaseToken?: string;
  replacementMode?: AppActorSubscriptionReplacementMode;
  quantity?: number;
  placement?: string | null;
};

type RestorePurchasesOptions = {
  syncWithAppStore?: boolean;
};

export type AppActorSearchAdsOptions =
  | AppActorAsaOptions
  | {
      options?: AppActorAsaOptions;
    };

function resolveSearchAdsOptions(
  options?: AppActorSearchAdsOptions
): AppActorAsaOptions {
  if (options instanceof AppActorAsaOptions) {
    return options;
  }
  return options?.options ?? new AppActorAsaOptions();
}

export class AppActor {
  static readonly instance = new AppActor(APP_ACTOR_SINGLETON_GUARD);

  private stagedAsaOptions?: AppActorAsaOptions;

  private constructor(guard: symbol) {
    if (guard !== APP_ACTOR_SINGLETON_GUARD) {
      throw new Error(
        'AppActor cannot be instantiated directly. Use AppActor.instance.'
      );
    }
  }

  readonly onCustomerInfoUpdated = new AppActorEventStream(
    'customer_info_updated',
    AppActorCustomerInfo.fromJson
  );

  readonly onReceiptPipelineEvent = new AppActorEventStream(
    'receipt_pipeline_event',
    AppActorReceiptPipelineEvent.fromJson
  );

  /**
   * iOS 16.4+: purchases the user starts in the App Store (promoted in-app purchases, win-back
   * offers). Nothing is bought until the app calls `purchaseFromIntent(intent)`, so register a
   * listener that does early (before or right after `configure()`) and keep it for the app's
   * lifetime. Intents that arrive while no listener exists are held and handed to the next
   * listener. An intent is forgotten five minutes after it arrived, and `reset()` drops held ones.
   * Never emitted on Android.
   */
  readonly onPurchaseIntent = new AppActorEventStream(
    PURCHASE_INTENT_EVENT_NAME,
    AppActorPurchaseIntent.fromJson
  );

  readonly onDeferredPurchaseResolved = new AppActorEventStream(
    'deferred_purchase_resolved',
    AppActorDeferredPurchaseEvent.fromJson
  );

  readonly onSdkLog = new AppActorEventStream(
    'sdk_log',
    AppActorSdkLogEvent.fromJson
  );

  enableSearchAdsTracking(options?: AppActorSearchAdsOptions): void {
    this.stagedAsaOptions = resolveSearchAdsOptions(options);
  }

  async configure(
    apiKey: AppActorApiKey,
    options: ConfigureOptions = {}
  ): Promise<void> {
    ensureDebugSdkLogSubscription();
    const resolvedApiKey = resolveApiKey(apiKey);
    const payload: JsonObject = {
      api_key: resolvedApiKey,
      ...(options.appUserId !== undefined
        ? { app_user_id: options.appUserId }
        : {}),
      options: {
        ...options.options?.toJson(),
        platform_info: {
          flavor: 'react-native',
          version: appActorReactNativeVersion,
        },
      },
    };

    this.identityVersion += 1;
    await execute(METHOD_NAMES.configure, payload);

    if (this.stagedAsaOptions && Platform.OS === 'ios') {
      await execute(
        METHOD_NAMES.enableAppleSearchAdsTracking,
        this.stagedAsaOptions.toJson()
      );
    }
  }

  async reset(): Promise<void> {
    this.identityVersion += 1;
    // Native forgets its stored purchase intents on reset, so the held ones and those that arrive
    // while it runs could no longer be bought.
    purchaseIntentResetsInFlight += 1;
    heldPurchaseIntents = [];
    try {
      await execute(METHOD_NAMES.reset);
    } finally {
      purchaseIntentResetsInFlight -= 1;
    }
    this.stagedAsaOptions = undefined;
    resetDebugSdkLogSubscription();
  }

  async sdkVersion(): Promise<string> {
    const response = await execute(METHOD_NAMES.getSdkVersion);
    return optionalString(response.value, 'value') ?? '';
  }

  async setLogLevel(level: AppActorLogLevel): Promise<void> {
    await execute(METHOD_NAMES.setLogLevel, { log_level: level });
  }

  async enableInstallReferrer(): Promise<void> {
    if (Platform.OS !== 'android') {
      return;
    }
    await execute(METHOD_NAMES.enableInstallReferrer);
  }

  // Invalidate multi-call link collection as soon as an identity transition starts.
  private identityVersion = 0;

  async logIn(appUserId: string): Promise<AppActorCustomerInfo> {
    this.identityVersion += 1;
    const response = await execute(METHOD_NAMES.logIn, {
      new_app_user_id: appUserId,
    });
    return AppActorCustomerInfo.fromJson(response);
  }

  async logOut(): Promise<boolean> {
    this.identityVersion += 1;
    const response = await execute(METHOD_NAMES.logOut);
    return asBoolean(response.value) === true;
  }

  async getAppUserId(): Promise<string | null> {
    const response = await execute(METHOD_NAMES.getAppUserId);
    return optionalString(response.value, 'value') ?? null;
  }

  async getIsAnonymous(): Promise<boolean> {
    const response = await execute(METHOD_NAMES.getIsAnonymous);
    return asBoolean(response.value) === true;
  }

  async purchasePackage(
    pkg: AppActorPackage,
    options: PurchasePackageOptions = {}
  ): Promise<AppActorPurchaseResult> {
    if (options.quantity != null) {
      if (!Number.isInteger(options.quantity)) {
        throw new Error('Purchase quantity must be an integer.');
      }
      if (options.quantity < 1) {
        throw new Error('Purchase quantity must be at least 1.');
      }
    }

    const placement = normalizePlacement(options.placement);
    const offeringId = options.offeringId ?? pkg.offeringId;
    const payload: JsonObject = {
      package_id: pkg.id,
      ...(offeringId != null ? { offering_id: offeringId } : {}),
      ...(options.oldPurchaseToken
        ? { old_purchase_token: options.oldPurchaseToken }
        : {}),
      ...(options.replacementMode
        ? { replacement_mode: options.replacementMode }
        : {}),
      ...(options.quantity != null ? { quantity: options.quantity } : {}),
      ...(placement ? { placement } : {}),
    };

    const response = await execute(METHOD_NAMES.purchasePackage, payload);
    return AppActorPurchaseResult.fromJson(response);
  }

  async restorePurchases(
    options: RestorePurchasesOptions = {}
  ): Promise<AppActorCustomerInfo> {
    const response = await execute(
      METHOD_NAMES.restorePurchases,
      options.syncWithAppStore != null
        ? { sync_with_app_store: options.syncWithAppStore }
        : {}
    );
    return AppActorCustomerInfo.fromJson(response);
  }

  async syncPurchases(): Promise<AppActorCustomerInfo> {
    return AppActorCustomerInfo.fromJson(
      await execute(METHOD_NAMES.syncPurchases)
    );
  }

  async quietSyncPurchases(): Promise<AppActorCustomerInfo> {
    return AppActorCustomerInfo.fromJson(
      await execute(METHOD_NAMES.quietSyncPurchases)
    );
  }

  async drainReceiptQueueAndRefreshCustomer(): Promise<AppActorCustomerInfo> {
    return AppActorCustomerInfo.fromJson(
      await execute(METHOD_NAMES.drainReceiptQueueAndRefreshCustomer)
    );
  }

  async setFallbackOfferings(
    bytes: Uint8Array | ArrayBuffer
  ): Promise<void> {
    const payload = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    await execute(METHOD_NAMES.setFallbackOfferings, {
      json_data: fromByteArray(payload),
    });
  }

  async getCustomerInfo(): Promise<AppActorCustomerInfo> {
    return AppActorCustomerInfo.fromJson(
      await execute(METHOD_NAMES.getCustomerInfo)
    );
  }

  async getOfferings(): Promise<AppActorOfferings> {
    return AppActorOfferings.fromJson(
      await execute(METHOD_NAMES.getOfferings)
    );
  }

  /**
   * Fetches offerings (see `getOfferings`) and returns the one with the given
   * `offeringKey`, or `undefined` if the app has no such offering.
   *
   * ```ts
   * const onboarding = await AppActor.instance.getOffering('onboarding');
   * ```
   */
  async getOffering(
    offeringKey: string
  ): Promise<AppActorOffering | undefined> {
    return (await this.getOfferings()).getOffering(offeringKey);
  }

  async activeEntitlementKeysOffline(): Promise<Set<string>> {
    const response = await execute(METHOD_NAMES.activeEntitlementKeysOffline);
    return new Set(asStringArray(response.keys));
  }

  async getCachedOfferings(): Promise<AppActorOfferings | null> {
    const response = await execute(METHOD_NAMES.getCachedOfferings);
    // 'current' is optional and omitted by the iOS encoder when no offering is
    // flagged current, so probe on the always-present 'all'/'verification' keys.
    const cached = unwrapCachedResponse(response, ['all', 'verification']);
    if (cached == null) {
      return null;
    }
    return AppActorOfferings.fromJson(cached);
  }

  async getCachedRemoteConfigs(): Promise<AppActorRemoteConfigs | null> {
    const response = await execute(METHOD_NAMES.getCachedRemoteConfigs);
    const cached = unwrapCachedResponse(response, ['items']);
    if (cached == null) {
      return null;
    }
    return AppActorRemoteConfigs.fromJson(cached);
  }

  async getCachedCustomerInfo(): Promise<AppActorCustomerInfo> {
    return AppActorCustomerInfo.fromJson(
      await execute(METHOD_NAMES.getCachedCustomerInfo)
    );
  }

  async canMakePurchases(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return true;
    }
    const response = await execute(METHOD_NAMES.canMakePurchases);
    return asBoolean(response.value) === true;
  }

  async getStorefront(): Promise<AppActorStorefront | null> {
    if (Platform.OS !== 'android') {
      return null;
    }
    const response = await execute(METHOD_NAMES.getStorefront);
    const cached = unwrapCachedResponse(response, ['store']);
    if (cached == null) {
      return null;
    }
    return AppActorStorefront.fromJson(cached);
  }

  async getStoreCapabilities(): Promise<Set<AppActorStoreCapability>> {
    if (Platform.OS !== 'android') {
      return new Set();
    }
    const response = await execute(METHOD_NAMES.getStoreCapabilities);
    const values = Array.isArray(response.value) ? response.value : [];
    return new Set(
      values
        .map((entry, index) =>
          parseStoreCapability(requireString(entry, `value[${index}]`))
        )
        .filter((entry): entry is AppActorStoreCapability => entry != null)
    );
  }

  async setAttributes(attributes: AppActorKeyValueInput): Promise<void> {
    await execute(METHOD_NAMES.setAttributes, {
      attributes: normalizeAttributes(attributes),
    });
  }

  async setAttribute(key: string, value: unknown): Promise<void> {
    validateCustomKey(key);
    await execute(METHOD_NAMES.setAttribute, {
      key,
      value: normalizeAttributeValue(value),
    });
  }

  async unsetAttribute(key: string): Promise<void> {
    validateCustomKey(key);
    await execute(METHOD_NAMES.unsetAttribute, { key });
  }

  async setEmail(email: string | null): Promise<void> {
    if (email != null) {
      validateEmail(email);
    }
    await execute(METHOD_NAMES.setEmail, { email: email ?? null });
  }

  async setDisplayName(displayName: string | null): Promise<void> {
    await execute(METHOD_NAMES.setDisplayName, {
      display_name: displayName ?? null,
    });
  }

  async setPhoneNumber(phoneNumber: string | null): Promise<void> {
    if (phoneNumber != null) {
      validatePhoneNumber(phoneNumber);
    }
    await execute(METHOD_NAMES.setPhoneNumber, {
      phone_number: phoneNumber ?? null,
    });
  }

  async setPushToken(pushToken: string | null): Promise<void> {
    await execute(METHOD_NAMES.setPushToken, {
      push_token: pushToken ?? null,
    });
  }

  /**
   * Update only the supplied Google DMA and IAB TCF signals. Null fields are unchanged.
   * Web validates the input without storing or sending it.
   */
  async setAdConsent(options?: AppActorAdConsent | null): Promise<void> {
    const payload = adConsentPayload(options);
    if (!payload || Platform.OS === 'web') return;
    await execute(METHOD_NAMES.setAdConsent, payload);
  }

  /** Read IABTCF_TCString once from iOS or Android preferences. */
  async collectIabTcfConsent(): Promise<void> {
    const platform = Platform.OS;
    if (platform !== 'android' && platform !== 'ios') return;
    await execute(METHOD_NAMES.collectIabTcfConsent);
  }

  async collectDeviceIdentifiers(): Promise<void> {
    await execute(METHOD_NAMES.collectDeviceIdentifiers);
  }

  async setIntegrationIdentifier(
    type: AppActorIntegrationIdentifier,
    value: string
  ): Promise<void> {
    await this.setCustomIntegrationIdentifier(type, value);
  }

  async unsetIntegrationIdentifier(
    type: AppActorIntegrationIdentifier
  ): Promise<void> {
    await this.unsetCustomIntegrationIdentifier(type);
  }

  async setCustomIntegrationIdentifier(
    type: AppActorIntegrationIdentifier | string,
    value: string
  ): Promise<void> {
    validateIntegrationIdentifierType(type);
    validateIntegrationIdentifierValue(value);
    await execute(METHOD_NAMES.setIntegrationIdentifier, {
      type,
      value,
    });
  }

  async unsetCustomIntegrationIdentifier(
    type: AppActorIntegrationIdentifier | string
  ): Promise<void> {
    validateIntegrationIdentifierType(type);
    await execute(METHOD_NAMES.setIntegrationIdentifier, {
      type,
      value: null,
    });
  }

  /**
   * Collect campaign fields from a host link. A valid fbclid is kept in
   * metadata and yields one timestamped fbc integration ID.
   */
  async collectAttributionFromUrl(url: string): Promise<void> {
    const link = parseAttributionUrl(url);
    if (!link) return;
    const version = this.identityVersion;
    let failure: { error: unknown } | undefined;
    for (const [type, value] of link.identifiers) {
      if (version !== this.identityVersion) break;
      try {
        await this.setCustomIntegrationIdentifier(type, value);
      } catch (error) {
        // A rejected ID must not discard the other IDs or the campaign.
        failure ??= { error };
      }
    }
    if (version === this.identityVersion) {
      await this.updateAttribution(
        AppActorAttribution.customProvider('deep_link', link.attribution)
      );
    }
    if (failure) throw failure.error;
  }

  async updateAttribution(attribution: AppActorAttribution): Promise<void> {
    const payload = attribution.toJson();
    await execute(METHOD_NAMES.updateAttribution, payload);
  }

  async getRemoteConfigs(): Promise<AppActorRemoteConfigs> {
    return AppActorRemoteConfigs.fromJson(
      await execute(METHOD_NAMES.getRemoteConfigs)
    );
  }

  async getExperimentAssignment(
    experimentKey: string
  ): Promise<AppActorExperimentAssignment | null> {
    const response = await execute(METHOD_NAMES.getExperimentAssignment, {
      experiment_key: experimentKey,
    });
    if (response.experiment_key == null) {
      return null;
    }
    return AppActorExperimentAssignment.fromJson(response);
  }

  /**
   * Resolves the user's standing in an experiment.
   *
   * Never `null`: when the user is not in the experiment the result reports
   * `isEnrolled === false`, `variantKey === null`, and every typed getter
   * returns its default. Same caching and errors as `getExperimentAssignment`.
   *
   * ```ts
   * const paywall = await AppActor.instance.getExperiment('paywall_test');
   * if (paywall.isVariant('annual_first')) showAnnualFirst();
   *
   * const showOnboarding = (await AppActor.instance.getExperiment('has_onboard')).boolValue(true);
   * const title = (await AppActor.instance.getExperiment('onboarding_flow')).get('title') ?? 'Welcome';
   * ```
   */
  async getExperiment(experimentKey: string): Promise<AppActorExperiment> {
    return new AppActorExperiment(
      experimentKey,
      await this.getExperimentAssignment(experimentKey)
    );
  }

  async getRemoteConfig(key: string): Promise<AppActorRemoteConfigItem | null> {
    const response = await execute(METHOD_NAMES.getRemoteConfig, { key });
    const cached = unwrapCachedResponse(response, ['key', 'value_type']);
    if (cached == null) {
      return null;
    }
    return AppActorRemoteConfigItem.fromJson(cached);
  }

  async getRemoteConfigBool(key: string): Promise<boolean | null> {
    return (await this.getRemoteConfig(key))?.boolValue ?? null;
  }

  async getRemoteConfigString(key: string): Promise<string | null> {
    return (await this.getRemoteConfig(key))?.stringValue ?? null;
  }

  async getRemoteConfigNumber(key: string): Promise<number | null> {
    return (await this.getRemoteConfig(key))?.numberValue ?? null;
  }

  async getRemoteConfigInt(key: string): Promise<number | null> {
    const value = (await this.getRemoteConfig(key))?.numberValue;
    if (value == null) {
      return null;
    }
    return Number.isInteger(value) ? value : null;
  }

  async presentOfferCodeRedeemSheet(): Promise<void> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError('presentOfferCodeRedeemSheet is iOS only');
    }
    await execute(METHOD_NAMES.presentOfferCodeRedeemSheet);
  }

  async getAsaDiagnostics(): Promise<AppActorAsaDiagnostics | null> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError('getAsaDiagnostics is iOS only');
    }
    const response = await execute(METHOD_NAMES.getAsaDiagnostics);
    const cached = unwrapCachedResponse(response, [
      'attribution_completed',
      'pending_purchase_event_count',
      'debug_mode',
    ]);
    if (cached == null) {
      return null;
    }
    return AppActorAsaDiagnostics.fromJson(cached);
  }

  async getPendingAsaPurchaseEventCount(): Promise<number> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError(
        'getPendingAsaPurchaseEventCount is iOS only'
      );
    }
    const response = await execute(METHOD_NAMES.getPendingAsaPurchaseEventCount);
    return optionalInteger(response.value, 'value') ?? 0;
  }

  async getAsaFirstInstallOnDevice(): Promise<boolean> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError('getAsaFirstInstallOnDevice is iOS only');
    }
    const response = await execute(METHOD_NAMES.getAsaFirstInstallOnDevice);
    return asBoolean(response.value) === true;
  }

  async getAsaFirstInstallOnAccount(): Promise<boolean> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError('getAsaFirstInstallOnAccount is iOS only');
    }
    const response = await execute(METHOD_NAMES.getAsaFirstInstallOnAccount);
    return asBoolean(response.value) === true;
  }

  async purchaseFromIntent(
    intent: AppActorPurchaseIntent
  ): Promise<AppActorPurchaseResult> {
    if (Platform.OS !== 'ios') {
      throw new UnsupportedError('purchaseFromIntent is iOS only');
    }
    const response = await execute(METHOD_NAMES.purchaseFromIntent, {
      intent_id: intent.intentId,
    });
    return AppActorPurchaseResult.fromJson(response);
  }
}

export default AppActor;

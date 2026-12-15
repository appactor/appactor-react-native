import {
  AppActorAttributionProvider,
  AppActorAttributionStatus,
  AppActorError,
  asString,
  byteLength,
  isIterable,
  isRecord,
  isoDate,
  type JsonObject,
} from './types';

export type AppActorKeyValueInput<T = unknown> =
  | Record<string, T>
  | Iterable<readonly [string, T]>;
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

export function validateCustomKey(key: string): void {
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

export function adConsentPayload(options?: AppActorAdConsent | null): JsonObject | null {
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

export function validateEmail(email: string): void {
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

export function validatePhoneNumber(phoneNumber: string): void {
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

export function validateIntegrationIdentifierType(type: string): void {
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

export function validateIntegrationIdentifierValue(value: string): void {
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

export function normalizeAttributeValue(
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

export function normalizeAttributes(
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

import {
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
    throw new Error('Custom attribute keys cannot start with "integration.".');
  }
  if (LEGACY_PROFILE_CURRENT_ALIASES.has(key)) {
    throw new Error(
      'Profile context fields are reserved for AppActor automatic profile context.'
    );
  }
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

import {
  AppActorOfferPaymentMode,
  AppActorPackageType,
  AppActorProductType,
  AppActorRecurrenceMode,
  AppActorStore,
  AppActorSubscriptionOfferType,
  AppActorSubscriptionPeriodUnit,
  AppActorVerificationResult,
  appActorModelEquals,
  mapStringLists,
  mapStringRecord,
  mapValues,
  optionalBoolean,
  optionalInteger,
  optionalNumber,
  optionalObjectArray,
  optionalString,
  parseOfferPaymentMode,
  parsePackageType,
  parseProductType,
  parseRecurrenceMode,
  parseStore,
  parseSubscriptionOfferType,
  parseSubscriptionPeriodUnit,
  parseVerificationResult,
  requireRecord,
  type JsonMap,
  type JsonObject,
} from './types';

export function normalizePlacement(placement?: string | null): string | undefined {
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

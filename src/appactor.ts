import { Platform } from 'react-native';
import { fromByteArray } from 'base64-js';
import { parseAttributionUrl } from './attribution-url';
import {
  AppActorAsaDiagnostics,
  AppActorAsaOptions,
  AppActorError,
  AppActorExperiment,
  AppActorExperimentAssignment,
  AppActorIntegrationIdentifier,
  AppActorLogLevel,
  AppActorOptions,
  AppActorRemoteConfigItem,
  AppActorRemoteConfigs,
  AppActorSdkLogEvent,
  AppActorStoreCapability,
  AppActorStorefront,
  AppActorSubscriptionReplacementMode,
  UnsupportedError,
  appActorReactNativeVersion,
  asBoolean,
  asStringArray,
  optionalInteger,
  optionalString,
  parseStoreCapability,
  requireString,
  type JsonObject,
} from './types';
import {
  AppActorEventStream,
  METHOD_NAMES,
  PURCHASE_INTENT_EVENT_NAME,
  ensureDebugSdkLogSubscription,
  execute,
  resetDebugSdkLogSubscription,
  resetNative,
  resolveApiKey,
  type AppActorApiKey,
  unwrapCachedResponse,
} from './bridge';
import {
  AppActorAttribution,
  adConsentPayload,
  normalizeAttributeValue,
  normalizeAttributes,
  type AppActorAdConsent,
  type AppActorKeyValueInput,
  validateCustomKey,
  validateEmail,
  validateIntegrationIdentifierType,
  validateIntegrationIdentifierValue,
  validatePhoneNumber,
} from './attributes';
import {
  AppActorCustomerInfo,
  AppActorDeferredPurchaseEvent,
  AppActorPurchaseIntent,
  AppActorPurchaseResult,
  AppActorReceiptPipelineEvent,
} from './purchases';
import {
  AppActorOffering,
  AppActorOfferings,
  AppActorPackage,
  normalizePlacement,
} from './paywall';

const APP_ACTOR_SINGLETON_GUARD = Symbol('AppActor.singleton');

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
    await resetNative();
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
    if (typeof url !== 'string' || !url.length || url.length > 8192) return;
    const version = this.identityVersion;
    try {
      await execute(METHOD_NAMES.collectAttributionFromUrl, { url });
      return;
    } catch (error) {
      if (!(error instanceof AppActorError) || error.code !== 1003) throw error;
    }
    // Only older plugins need separate identifier and campaign writes.
    if (version !== this.identityVersion) return;
    const link = parseAttributionUrl(url);
    if (!link) return;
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

import contract from '../../contract/bridge.json';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import packageJson from '../../package.json';

type ExecuteFn = (
  method: string,
  payload: string
) => Promise<string | null>;

var mockExecute: jest.MockedFunction<ExecuteFn>;
// Set by the mock factory only: an initializer here would run after the import and drop the
// listener the module adds at import.
var mockNativeEventListeners!: Array<
  (event: { name?: string; json?: string }) => void
>;

jest.mock('react-native', () => {
  mockExecute = jest.fn<ExecuteFn>();
  mockNativeEventListeners = [];

  return {
    TurboModuleRegistry: { get: () => null },
    NativeModules: {
      AppactorReactNative: {
        execute: mockExecute,
      },
    },
    NativeEventEmitter: jest.fn().mockImplementation(() => ({
      addListener: (
        _eventName: string,
        callback: (event: { name?: string; json?: string }) => void
      ) => {
        mockNativeEventListeners.push(callback);
        return { remove: jest.fn() };
      },
    })),
    Platform: {
      OS: 'ios',
      select: ({ ios, android }: { ios?: string; android?: string }) =>
        ios ?? android,
    },
  };
});

import {
  AppActor,
  appActorReactNativeVersion,
  AppActorAsaDiagnostics,
  AppActorAsaOptions,
  AppActorAttributeValue,
  AppActorAttribution,
  AppActorAttributionProvider,
  AppActorAttributionStatus,
  appActorAttributionProviderFromString,
  appActorAttributionProviderWireValue,
  appActorAttributionStatusFromString,
  AppActorCustomerInfo,
  AppActorDeferredPurchaseEvent,
  AppActorError,
  type AppActorEventSubscription,
  AppActorConfigValueType,
  AppActorEntitlementInfo,
  AppActorExperiment,
  AppActorExperimentAssignment,
  AppActorExperimentTarget,
  AppActorIntegrationIdentifier,
  appActorIntegrationIdentifierFromString,
  AppActorLogLevel,
  AppActorOfferPaymentMode,
  appActorOfferPaymentModeFromString,
  appActorOfferPaymentModeWireValue,
  AppActorOptions,
  AppActorOffering,
  AppActorOfferings,
  AppActorPackage,
  AppActorPackageType,
  appActorPackageTypeFromString,
  appActorPackageTypeWireValue,
  appActorModelEquals,
  AppActorPlatformKeys,
  AppActorPricingPhase,
  AppActorPurchaseInfo,
  AppActorReceiptPipelineEvent,
  AppActorPurchaseIntent,
  AppActorPurchaseResult,
  AppActorProductType,
  AppActorPurchaseStatus,
  appActorPurchaseStatusFromString,
  appActorPurchaseStatusWireValue,
  AppActorRecurrenceMode,
  appActorRecurrenceModeFromString,
  appActorRecurrenceModeWireValue,
  AppActorRemoteConfigItem,
  AppActorRemoteConfigs,
  AppActorStoreCapability,
  appActorStoreCapabilityFromString,
  appActorStoreCapabilityWireValue,
  AppActorStore,
  appActorStoreFromString,
  appActorStoreWireValue,
  AppActorStorefront,
  AppActorSubscriptionOffer,
  AppActorSubscriptionOfferType,
  appActorSubscriptionOfferTypeFromString,
  appActorSubscriptionOfferTypeWireValue,
  AppActorSubscriptionPeriod,
  AppActorSubscriptionPeriodUnit,
  appActorSubscriptionPeriodUnitFromString,
  appActorSubscriptionPeriodUnitWireValue,
  AppActorSubscriptionReplacementMode,
  appActorSubscriptionReplacementModeFromString,
  AppActorSubscriptionInfo,
  AppActorSubscriptionStatus,
  appActorSubscriptionStatusFromString,
  appActorSubscriptionStatusWireValue,
  AppActorTokenBalance,
  AppActorVerificationResult,
  appActorVerificationResultIsVerified,
  appActorVerificationResultWireValue,
  UnsupportedError,
} from '../index';
import { Platform } from 'react-native';

// The listener the module adds at import; beforeEach empties mockNativeEventListeners, so it is
// kept here.
const importTimeNativeListeners = [...mockNativeEventListeners];
const purchaseIntentSubscriptions: AppActorEventSubscription[] = [];

function emitPurchaseIntent(
  intentId: string,
  extra: Record<string, unknown> = {}
): void {
  for (const nativeListener of [
    ...importTimeNativeListeners,
    ...mockNativeEventListeners,
  ]) {
    nativeListener({
      name: 'purchase_intent_received',
      json: JSON.stringify({
        intent_id: intentId,
        product_id: 'com.app.monthly',
        ...extra,
      }),
    });
  }
}

function listenForPurchaseIntents(
  listener: (intent: AppActorPurchaseIntent) => void
): AppActorEventSubscription {
  const subscription = AppActor.instance.onPurchaseIntent.listen(listener);
  purchaseIntentSubscriptions.push(subscription);
  return subscription;
}

function deliveredIntentIds(listener: jest.Mock): string[] {
  return listener.mock.calls.map(
    (call) => (call[0] as AppActorPurchaseIntent).intentId
  );
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function success(value: unknown): string {
  return JSON.stringify({ success: value });
}

function testPackage(
  options: {
    id?: string;
    packageType?: AppActorPackageType;
    productId?: string;
    storeProductId?: string;
    basePlanId?: string;
    offerId?: string;
    offeringId?: string;
    lookupKey?: string;
  } = {}
): AppActorPackage {
  return new AppActorPackage(
    options.id ?? 'monthly',
    options.packageType ?? AppActorPackageType.Monthly,
    options.productId ?? 'com.app.monthly',
    options.storeProductId,
    AppActorProductType.Subscription,
    AppActorStore.AppStore,
    options.basePlanId,
    options.offerId,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    options.offeringId,
    options.lookupKey
  );
}

describe('AppActor React Native', () => {
  beforeEach(async () => {
    mockExecute.mockReset();
    mockNativeEventListeners.splice(0, mockNativeEventListeners.length);
    (Platform as { OS: string }).OS = 'ios';
    mockExecute.mockResolvedValue(success(null));
    await AppActor.instance.reset();
    mockExecute.mockReset();
  });

  afterEach(() => {
    for (const subscription of purchaseIntentSubscriptions.splice(0)) {
      subscription.remove();
    }
  });

  it('configures with wrapper platform info and staged ASA on iOS', async () => {
    mockExecute.mockResolvedValue(success(null));

    AppActor.instance.enableSearchAdsTracking();
    await AppActor.instance.configure('pk_test_123', {
      options: new AppActorOptions(AppActorLogLevel.Debug),
    });

    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      'configure',
      JSON.stringify({
        api_key: 'pk_test_123',
        options: {
          log_level: 'debug',
          platform_info: {
            flavor: 'react-native',
            version: appActorReactNativeVersion,
          },
        },
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      'enable_apple_search_ads_tracking',
      JSON.stringify({
        auto_track_purchases: true,
        track_in_sandbox: false,
        debug_mode: false,
      })
    );
  });

  it('accepts direct ASA options before configure, like Flutter', async () => {
    mockExecute.mockResolvedValue(success(null));

    AppActor.instance.enableSearchAdsTracking(
      new AppActorAsaOptions(false, true, true)
    );
    await AppActor.instance.configure('pk_test_123');

    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      'enable_apple_search_ads_tracking',
      JSON.stringify({
        auto_track_purchases: false,
        track_in_sandbox: true,
        debug_mode: true,
      })
    );
  });

  it('accepts plain platform keys and rejects a missing platform', async () => {
    mockExecute.mockResolvedValue(success(null));
    (Platform as { OS: string }).OS = 'ios';
    await AppActor.instance.configure({ apple: 'pk_apple' });
    expect(mockExecute).toHaveBeenCalledWith('configure', expect.stringContaining('pk_apple'));
    (Platform as { OS: string }).OS = 'android';
    await AppActor.instance.configure({ google: 'pk_google' });
    expect(mockExecute).toHaveBeenCalledWith('configure', expect.stringContaining('pk_google'));
    await AppActor.instance.configure({ ios: 'ios_key', android: 'android_key' });
    expect(mockExecute).toHaveBeenCalledWith('configure', expect.stringContaining('android_key'));
    await expect(AppActor.instance.configure({ apple: 'apple' })).rejects.toThrow('Missing API key');
  });

  it('selects platform keys for Android and does not run ASA there', async () => {
    (Platform as { OS: string }).OS = 'android';
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.configure(
      new AppActorPlatformKeys('pk_ios', 'pk_android')
    );

    expect(mockExecute).toHaveBeenCalledTimes(1);
    expect(mockExecute).toHaveBeenCalledWith(
      'configure',
      JSON.stringify({
        api_key: 'pk_android',
        options: {
          platform_info: {
            flavor: 'react-native',
            version: appActorReactNativeVersion,
          },
        },
      })
    );
  });

  it('rejects platform keys on unsupported platforms with UnsupportedError', async () => {
    (Platform as { OS: string }).OS = 'windows';

    await expect(
      AppActor.instance.configure(
        new AppActorPlatformKeys('pk_ios', 'pk_android')
      )
    ).rejects.toBeInstanceOf(UnsupportedError);
  });

  it('forwards empty-string appUserId like Flutter', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.configure('pk_test_123', {
      appUserId: '',
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'configure',
      JSON.stringify({
        api_key: 'pk_test_123',
        app_user_id: '',
        options: {
          platform_info: {
            flavor: 'react-native',
            version: appActorReactNativeVersion,
          },
        },
      })
    );
  });

  it('keeps customer info events flowing after reset and reconfigure', async () => {
    mockExecute.mockResolvedValue(success(null));

    const listener = jest.fn();
    AppActor.instance.onCustomerInfoUpdated.listen(listener);

    await AppActor.instance.configure('pk_test_123');
    await AppActor.instance.reset();
    await AppActor.instance.configure('pk_test_123');

    for (const nativeListener of mockNativeEventListeners) {
      nativeListener({
        name: 'customer_info_updated',
        json: JSON.stringify({
          app_user_id: 'user_reset_123',
        }),
      });
    }

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        appUserId: 'user_reset_123',
      })
    );
  });

  it('serializes purchasePackage with quantity and trimmed placement', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    const pkg = testPackage();

    const result = await AppActor.instance.purchasePackage(pkg, {
      quantity: 3,
      placement: '  onboarding_paywall  ',
    });

    expect(result.status).toBe(AppActorPurchaseStatus.Purchased);
    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
        quantity: 3,
        placement: 'onboarding_paywall',
      })
    );
  });

  it('purchasePackage omits null placement from the native payload', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    await AppActor.instance.purchasePackage(testPackage(), {
      placement: null,
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
      })
    );
  });

  it('purchasePackage omits blank placement from the native payload', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    await AppActor.instance.purchasePackage(testPackage(), {
      placement: '   ',
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
      })
    );
  });

  it('purchasePackage serializes max length placement', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    const placement = 'x'.repeat(255);
    await AppActor.instance.purchasePackage(testPackage(), {
      placement,
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
        placement,
      })
    );
  });

  it('purchasePackage omits overlong placement from the native payload', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    await AppActor.instance.purchasePackage(testPackage(), {
      placement: 'x'.repeat(256),
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
      })
    );
  });

  it('purchasePackage rejects invalid quantity before native dispatch', async () => {
    await expect(
      AppActor.instance.purchasePackage(testPackage(), { quantity: 0 })
    ).rejects.toThrow('Purchase quantity must be at least 1.');

    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('purchasePackage rejects non-integer quantity before native dispatch', async () => {
    for (const q of [1.5, NaN, Infinity]) {
      await expect(
        AppActor.instance.purchasePackage(testPackage(), { quantity: q })
      ).rejects.toThrow('Purchase quantity must be an integer.');
    }

    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('serializes empty-string optional package identifiers when non-null', () => {
    const pkg = testPackage({
      storeProductId: '',
      basePlanId: '',
      offerId: '',
      offeringId: '',
    });

    expect(pkg.toPurchaseParams()).toEqual({
      package_id: 'monthly',
      store_product_id: '',
      product_id: 'com.app.monthly',
      product_type: 'subscription',
      store: 'app_store',
      base_plan_id: '',
      offer_id: '',
      offering_id: '',
    });
  });

  it('purchasePackage forwards empty-string offering id when non-null', async () => {
    mockExecute.mockResolvedValue(success({ status: 'success' }));

    await AppActor.instance.purchasePackage(testPackage({ offeringId: '' }));

    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_package',
      JSON.stringify({
        package_id: 'monthly',
        offering_id: '',
      })
    );
  });

  it('serializes restorePurchases with syncWithAppStore when provided', async () => {
    mockExecute.mockResolvedValue(
      success({ app_user_id: 'user_restore_123' })
    );

    const result = await AppActor.instance.restorePurchases({
      syncWithAppStore: true,
    });

    expect(result.appUserId).toBe('user_restore_123');
    expect(mockExecute).toHaveBeenCalledWith(
      'restore_purchases',
      JSON.stringify({
        sync_with_app_store: true,
      })
    );
  });

  it('normalizes custom attributes before native dispatch', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.setAttributes({
      plan: AppActorAttributeValue.string('pro'),
      flags: AppActorAttributeValue.boolList([true, false]),
      last_seen: new Date('2026-05-16T12:00:00.000Z'),
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'set_attributes',
      JSON.stringify({
        attributes: {
          plan: 'pro',
          flags: [true, false],
          last_seen: {
            value: '2026-05-16T12:00:00.000Z',
            valueType: 'date',
          },
        },
      })
    );
  });

  it('accepts iterable attribute entries like Map', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.setAttributes(
      new Map<string, unknown>([
        ['plan', 'pro'],
        ['trial', true],
        ['last_seen', new Date('2026-05-16T12:00:00.000Z')],
      ])
    );

    expect(mockExecute).toHaveBeenCalledWith(
      'set_attributes',
      JSON.stringify({
        attributes: {
          plan: 'pro',
          trial: true,
          last_seen: {
            value: '2026-05-16T12:00:00.000Z',
            valueType: 'date',
          },
        },
      })
    );
  });

  it('accepts primitive iterable attribute values like Set', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.setAttributes({
      eligible_products: new Set(['monthly', 'annual']),
    });

    expect(mockExecute).toHaveBeenCalledWith(
      'set_attributes',
      JSON.stringify({
        attributes: {
          eligible_products: ['monthly', 'annual'],
        },
      })
    );
  });

  it('accepts iterable attribution metadata entries like Map', () => {
    const attribution = new AppActorAttribution({
      provider: AppActorAttributionProvider.Adjust,
      metadata: new Map<string, unknown>([
        ['campaign_weight', 1.5],
        ['captured_at', new Date('2026-05-16T12:00:00.000Z')],
      ]),
    });

    expect(attribution.toJson()).toEqual({
      provider: 'adjust',
      metadata: {
        campaign_weight: 1.5,
        captured_at: {
          value: '2026-05-16T12:00:00.000Z',
          valueType: 'date',
        },
      },
    });
  });

  it('accepts primitive iterable attribution metadata values like Set', () => {
    const attribution = new AppActorAttribution({
      provider: AppActorAttributionProvider.Adjust,
      metadata: {
        platforms: new Set(['ios', 'android']),
      },
    });

    expect(attribution.toJson()).toEqual({
      provider: 'adjust',
      metadata: {
        platforms: ['ios', 'android'],
      },
    });
  });

  it('accepts Flutter-style attribution init objects', () => {
    const attribution = new AppActorAttribution({
      provider: AppActorAttributionProvider.AppleSearchAds,
      campaignName: 'spring_sale',
      adGroup: 'brand_search',
      attributedAt: new Date('2026-05-16T12:00:00.000Z'),
      metadata: {
        source: 'react-native',
      },
    });

    expect(attribution.toJson()).toEqual({
      provider: 'apple_search_ads',
      campaign_name: 'spring_sale',
      ad_group: 'brand_search',
      attributed_at: '2026-05-16T12:00:00.000Z',
      metadata: {
        source: 'react-native',
      },
    });
  });

  it('routes attribution bridge calls through updateAttribution', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.updateAttribution(
      new AppActorAttribution({
        provider: AppActorAttributionProvider.Meta,
        source: 'facebook',
        campaign: 'spring_sale',
        metadata: {
          rank: 2,
        },
      })
    );
    await AppActor.instance.updateAttribution(
      AppActorAttribution.customProvider('partner_network', {
        adGroup: 'prospecting',
        ad: 'video_a',
        keyword: 'watch_faces',
        creative: 'hero_cut',
      })
    );

    expect(mockExecute).toHaveBeenCalledTimes(2);
    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      'update_attribution',
      JSON.stringify({
        provider: 'meta',
        source: 'facebook',
        campaign: 'spring_sale',
        metadata: {
          rank: 2,
        },
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      'update_attribution',
      JSON.stringify({
        provider: 'partner_network',
        keyword: 'watch_faces',
        ad_group: 'prospecting',
        ad: 'video_a',
        creative: 'hero_cut',
      })
    );
  });

  it('custom attribute keys reject reserved prefixes before native dispatch', async () => {
    const cases: Array<() => Promise<void>> = [
      () => AppActor.instance.setAttribute('', 'x'),
      () => AppActor.instance.setAttribute('$email', 'x'),
      () => AppActor.instance.setAttribute('appactor.source', 'x'),
      () => AppActor.instance.setAttribute('integration.adjust_id', 'x'),
      () => AppActor.instance.setAttribute('appVersion', 'x'),
      () => AppActor.instance.setAttribute('platform', 'x'),
      () => AppActor.instance.setAttribute('userCountry', 'x'),
      () => AppActor.instance.setAttributes({ 'AppActor.source': 'x' }),
      () => AppActor.instance.setAttribute('x'.repeat(65), 'x'),
      () => AppActor.instance.setAttribute('bad key', 'x'),
    ];

    for (const run of cases) {
      await expect(run()).rejects.toThrow();
    }
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('attribute values reject backend-incompatible shapes before native dispatch', async () => {
    const cases: Array<() => Promise<void>> = [
      () => AppActor.instance.setAttribute('score', Number.NaN),
      () => AppActor.instance.setAttributes({ nested: { value: true } }),
      () => AppActor.instance.setAttribute('mixed_array', ['a', 1]),
      () =>
        AppActor.instance.setAttribute(
          'too_many',
          Array.from({ length: 21 }, (_, index) => `item_${index}`)
        ),
    ];

    for (const run of cases) {
      await expect(run()).rejects.toThrow();
    }
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('attribution canonical fields and metadata keys validate before native dispatch', async () => {
    const cases: Array<() => Promise<void>> = [
      () =>
        AppActor.instance.updateAttribution(
          new AppActorAttribution({
            provider: AppActorAttributionProvider.Custom,
            providerName: ' facebook',
          })
        ),
      () =>
        AppActor.instance.updateAttribution(
          new AppActorAttribution({
            provider: AppActorAttributionProvider.Custom,
            campaignName: 'x'.repeat(1025),
          })
        ),
      () =>
        AppActor.instance.updateAttribution(
          new AppActorAttribution({
            provider: AppActorAttributionProvider.Custom,
            metadata: { 'appactor.private': 'x' },
          })
        ),
      () =>
        AppActor.instance.updateAttribution(
          new AppActorAttribution({
            provider: AppActorAttributionProvider.Custom,
            metadata: { 'integration.adjust_id': 'x' },
          })
        ),
    ];

    for (const run of cases) {
      await expect(run()).rejects.toThrow();
    }
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('keeps the version sent to native equal to package.json', () => {
    expect(appActorReactNativeVersion).toBe(packageJson.version);
  });

  it('sends explicit nulls for undefined profile fields from JavaScript', async () => {
    mockExecute.mockResolvedValue(success(null));
    const sdk = AppActor.instance;
    const missing = undefined as unknown as string;
    await sdk.setEmail(missing);
    await sdk.setDisplayName(missing);
    await sdk.setPhoneNumber(missing);
    await sdk.setPushToken(missing);
    expect(mockExecute.mock.calls.map(([method, json]) => [method, JSON.parse(json)])).toEqual([
      ['set_email', { email: null }],
      ['set_display_name', { display_name: null }],
      ['set_phone_number', { phone_number: null }],
      ['set_push_token', { push_token: null }],
    ]);
  });

  it('routes profile helpers through the native bridge', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.setEmail('user@example.com');
    await AppActor.instance.setDisplayName('Ada Lovelace');
    await AppActor.instance.setPhoneNumber('+15551234567');
    await AppActor.instance.setPushToken('push-token-123');
    await AppActor.instance.collectDeviceIdentifiers();

    expect(
      mockExecute.mock.calls.map((call) => call[0])
    ).toEqual([
      'set_email',
      'set_display_name',
      'set_phone_number',
      'set_push_token',
      'collect_device_identifiers',
    ]);
    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      'set_email',
      JSON.stringify({ email: 'user@example.com' })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      'set_display_name',
      JSON.stringify({ display_name: 'Ada Lovelace' })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      3,
      'set_phone_number',
      JSON.stringify({ phone_number: '+15551234567' })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      4,
      'set_push_token',
      JSON.stringify({ push_token: 'push-token-123' })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      5,
      'collect_device_identifiers',
      JSON.stringify({})
    );
  });

  it('rejects invalid profile helper values before native dispatch', async () => {
    await expect(AppActor.instance.setEmail('bad-email')).rejects.toThrow(
      'Email must be valid.'
    );
    await expect(AppActor.instance.setPhoneNumber('abc')).rejects.toThrow(
      'Phone number must be valid.'
    );
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('rejects non-string integration inputs before calling native', async () => {
    const sdk = AppActor.instance;
    for (const input of [123, true, ['custom_id'], null, undefined]) {
      const invalid = input as unknown as string;
      const typeError = {
        name: 'AppActorError',
        code: AppActorError.codeValidation,
        message: 'Integration identifier type must be a string.',
      };
      await expect(sdk.setCustomIntegrationIdentifier(invalid, 'abc')).rejects.toMatchObject(typeError);
      await expect(sdk.unsetCustomIntegrationIdentifier(invalid)).rejects.toMatchObject(typeError);
      await expect(sdk.setCustomIntegrationIdentifier('custom_id', invalid)).rejects.toMatchObject({
        name: 'AppActorError',
        code: AppActorError.codeValidation,
        message: 'Integration identifier value must be a string.',
      });
    }
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('sends only supplied consent signals and collects TCF on iOS and Android', async () => {
    mockExecute.mockResolvedValue(success(null));
    const sdk = AppActor.instance;
    await sdk.setAdConsent();
    await sdk.setAdConsent(null);
    await sdk.setAdConsent({});
    await sdk.setAdConsent({ adUserData: null, adPersonalization: undefined, tcString: null });
    await sdk.setAdConsent({ adUserData: undefined, adPersonalization: null, tcString: undefined });
    expect(mockExecute).not.toHaveBeenCalled();
    await sdk.collectIabTcfConsent();
    await sdk.setAdConsent({ adUserData: false, adPersonalization: true, tcString: 'abc.DEF-1' });
    (Platform as { OS: string }).OS = 'android';
    await sdk.setAdConsent({ adPersonalization: false, adUserData: null });
    await sdk.collectIabTcfConsent();
    expect(mockExecute.mock.calls.map(([method, json]) => [method, JSON.parse(json)])).toEqual([
      ['collect_iab_tcf_consent', {}],
      ['set_ad_consent', { ad_user_data: false, ad_personalization: true, tc_string: 'abc.DEF-1' }],
      ['set_ad_consent', { ad_personalization: false }],
      ['collect_iab_tcf_consent', {}],
    ]);
  });

  it('validates the entire consent update before sending it', async () => {
    for (const invalid of ['true', [], { adUserData: 0 }, { adPersonalization: 'false' }, { tcString: 1 }]) {
      await expect(AppActor.instance.setAdConsent(invalid as never)).rejects.toThrow(TypeError);
    }
    for (const tcString of [
      '', ' ', ' a', 'a ', 'a b', 'a\nb', 'a\u00a0b', 'a\u0085b', 'a\u200bb',
      'a\u001cb', 'a\u001db', 'a\u001eb', 'a\u001fb', 'é'.repeat(513),
    ]) {
      await expect(AppActor.instance.setAdConsent({ adUserData: true, tcString })).rejects.toThrow('tcString');
    }
    expect(mockExecute).not.toHaveBeenCalled();
    mockExecute.mockResolvedValue(success(null));
    await AppActor.instance.setAdConsent({ tcString: 'é'.repeat(512) });
    expect(mockExecute).toHaveBeenCalledWith('set_ad_consent', JSON.stringify({ tc_string: 'é'.repeat(512) }));
  });

  it('validates consent on web without dispatching or storing it', async () => {
    (Platform as { OS: string }).OS = 'web';
    await AppActor.instance.setAdConsent({ adUserData: false, tcString: 'abc' });
    await AppActor.instance.collectIabTcfConsent();
    await expect(AppActor.instance.setAdConsent({ tcString: ' ' })).rejects.toThrow('tcString');
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('keeps system keys reserved and allows their unprefixed custom names', async () => {
    const attributes: Record<string, string> = {};
    for (const key of [
      'manufacturer', 'osBuild', 'osApiLevel', 'limitAdTracking', 'tcString', 'adUserData', 'adPersonalization',
    ]) {
      await expect(AppActor.instance.setAttribute('$' + key, 'custom')).rejects.toThrow();
      attributes[key] = 'custom';
    }
    expect(mockExecute).not.toHaveBeenCalled();
    mockExecute.mockResolvedValue(success(null));
    await AppActor.instance.setAttributes(attributes);
    expect(mockExecute).toHaveBeenCalledWith('set_attributes', JSON.stringify({ attributes }));
  });

  it('round trips every wire key and sends it unchanged', async () => {
    mockExecute.mockResolvedValue(success(null));
    const expected = contract.identifiers;
    expect(expected).toHaveLength(53);
    expect(Object.values(AppActorIntegrationIdentifier)).toEqual(expected);
    for (const [name, wire] of Object.entries(AppActorIntegrationIdentifier)) {
      expect(appActorIntegrationIdentifierFromString(wire)).toBe(wire);
      expect(appActorIntegrationIdentifierFromString(name[0]!.toLowerCase() + name.slice(1))).toBe(wire);
      await AppActor.instance.setIntegrationIdentifier(wire, 'id');
      expect(mockExecute).toHaveBeenLastCalledWith(contract.identifierMethod, JSON.stringify({ type: wire, value: 'id' }));
    }
  });

  it('matches the native router contract for null clears, TCF, URLs and plugin errors', async () => {
    mockExecute.mockResolvedValue(success(null));
    const sdk = AppActor.instance;
    await sdk.setEmail(null);
    await sdk.setDisplayName(null);
    await sdk.setPhoneNumber(null);
    await sdk.setPushToken(null);
    await sdk.collectIabTcfConsent();
    await sdk.collectAttributionFromUrl(contract.calls[5]!.payload.url!);
    expect(mockExecute.mock.calls.map(([method, json]) => ({ method, payload: JSON.parse(json) }))).toEqual(contract.calls);
    for (const { code } of contract.errors) {
      mockExecute.mockResolvedValueOnce(JSON.stringify({ error: { code, message: 'Plugin error' } }));
      await expect(sdk.setEmail(null)).rejects.toMatchObject({ code });
    }
  });

  it('matches native URL parsing when only the legacy bridge is available', async () => {
    useLegacyPlugin();
    for (const entry of contract.urls) {
      mockExecute.mockClear();
      await AppActor.instance.collectAttributionFromUrl(entry.url + 'x'.repeat(entry.pad));
      const writes = legacyCalls().filter(([method]) => method === 'update_attribution');
      expect(writes).toHaveLength(entry.accepted ? 1 : 0);
      if (!entry.accepted) {
        expect(legacyCalls()).toEqual([]);
        continue;
      }
      const payload = JSON.parse(writes[0]![1]);
      expect(payload.click_id ?? null).toEqual(entry.clickId);
      expect(payload.campaign ?? null).toEqual(entry.campaign);
    }
  });

  const unknownMethod = JSON.stringify({ error: { code: 1003, message: 'Unknown method' } });
  function useLegacyPlugin() {
    mockExecute.mockImplementation(async (method) =>
      method === 'collect_attribution_from_url' ? unknownMethod : success({ app_user_id: 'new_user' })
    );
  }
  function legacyCalls() {
    return mockExecute.mock.calls.filter(([method]) => method !== 'collect_attribution_from_url');
  }

  it('sends the URL once and never replays an invalid request', async () => {
    const url = 'app://open?ttclid=t&gclid=g&utm_campaign=yaz🔥';
    mockExecute.mockResolvedValueOnce(success(null));
    await AppActor.instance.collectAttributionFromUrl(url);
    expect(mockExecute.mock.calls).toEqual([['collect_attribution_from_url', JSON.stringify({ url })]]);
    mockExecute.mockResolvedValueOnce(JSON.stringify({ error: { code: 1002, message: 'Invalid' } }));
    await expect(AppActor.instance.collectAttributionFromUrl(url)).rejects.toMatchObject({ code: 1002 });
    expect(mockExecute).toHaveBeenCalledTimes(2);
  });

  it('dispatches only valid click IDs and campaign fields from a link', async () => {
    useLegacyPlugin();
    await AppActor.instance.collectAttributionFromUrl(
      'app://open?ttclid=&gclid=%0A&fbclid=%ZZ&gbraid=' + 'x'.repeat(256) + '#?gclid=x'
    );
    expect(legacyCalls()).toEqual([]);
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1789123456789);
    await AppActor.instance.collectAttributionFromUrl(
      'app://open?ttclid=t&gclid=g&gclid=later&gbraid=b&wbraid=w&fbclid=f&fbclid=later&fbc=ignored' +
        '&utm_source=shop&utm_medium=cpc&utm_campaign=Big+Sale&utm_term=caf%C3%A9&utm_content=ad&utm_id=42&ip=ignored'
    );
    clock.mockRestore();
    expect(legacyCalls().map(([method, json]) => [method, JSON.parse(json!)])).toEqual([
      ['set_integration_identifier', { type: 'ttclid', value: 't' }],
      ['set_integration_identifier', { type: 'gclid', value: 'g' }],
      ['set_integration_identifier', { type: 'gbraid', value: 'b' }],
      ['set_integration_identifier', { type: 'wbraid', value: 'w' }],
      ['set_integration_identifier', { type: 'fbc', value: 'fb.1.1789123456789.f' }],
      ['update_attribution', {
        provider: 'deep_link', network: 'shop', provider_name: 'shop', source: 'shop', medium: 'cpc', campaign: 'Big Sale',
        keyword: 'café', creative: 'ad', campaign_id: '42', click_id: 't', metadata: { fbclid: 'f' },
      }],
    ]);
  });

  it('ignores malformed links and preserves raw Unicode and click priority', async () => {
    useLegacyPlugin();
    for (const url of [null, undefined, 'app://x#́?gclid=x', 'app://x?utm_source=%E2%80%8B&utm_medium=%EF%BB%BF']) {
      await AppActor.instance.collectAttributionFromUrl(url as string);
    }
    expect(legacyCalls()).toEqual([]);
    await AppActor.instance.collectAttributionFromUrl('app://x?fbclid=f&utm_campaign=yaz_kampanyası🔥');
    expect(JSON.parse(legacyCalls()[1]![1]!)).toEqual({
      provider: 'deep_link', network: 'deep_link', provider_name: 'deep_link', source: 'deep_link',
      campaign: 'yaz_kampanyası🔥', click_id: 'f', metadata: { fbclid: 'f' },
    });
    await AppActor.instance.collectAttributionFromUrl('app://x?wbraid=w&gbraid=b&gclid=g&utm_source=google');
    expect(JSON.parse(legacyCalls()[5]![1]!)).toMatchObject({
      provider: 'deep_link', network: 'google', provider_name: 'google', source: 'google', click_id: 'g',
    });
  });

  it('accepts exact field and link limits and skips oversized values', async () => {
    useLegacyPlugin();
    for (const [key, limit] of Object.entries({ utm_source: 64, utm_id: 120, fbclid: 255 })) {
      const url = 'app://o?' + key + '=' + 'x'.repeat(limit);
      await AppActor.instance.collectAttributionFromUrl(url);
      await AppActor.instance.collectAttributionFromUrl(url + 'x');
    }
    const url = 'app://o?fbclid=f#'.padEnd(8192, 'x');
    await AppActor.instance.collectAttributionFromUrl(url);
    await AppActor.instance.collectAttributionFromUrl(url + 'x');
    expect(legacyCalls().map(([method]) => method)).toEqual([
      'update_attribution', 'update_attribution',
      'set_integration_identifier', 'update_attribution',
      'set_integration_identifier', 'update_attribution',
    ]);
  });

  it.each(['reset', 'logIn', 'logOut', 'configure'] as const)(
    'stops fbc and attribution when %s overtakes the native URL request',
    async (action) => {
      useLegacyPlugin();
      const sdk = AppActor.instance;
      const collecting = sdk.collectAttributionFromUrl('app://o?gclid=g&fbclid=f');
      if (action === 'logIn') await sdk.logIn('new_user');
      else if (action === 'configure') await sdk.configure('pk_test');
      else await sdk[action]();
      await collecting;
      const expected = { reset: 'reset', logIn: 'log_in', logOut: 'log_out', configure: 'configure' };
      expect(legacyCalls().map(([method]) => method)).toEqual([expected[action]]);
      expect(mockExecute.mock.calls[0]![0]).toBe('collect_attribution_from_url');
    }
  );

  it('still sends other identifiers and the campaign after a failed ID and reports the error', async () => {
    useLegacyPlugin();
    mockExecute.mockResolvedValueOnce(unknownMethod);
    mockExecute.mockRejectedValueOnce(new Error('bridge failure'));
    await expect(AppActor.instance.collectAttributionFromUrl('app://o?gclid=g&gbraid=b')).rejects.toThrow();
    expect(legacyCalls().map(([method]) => method)).toEqual([
      'set_integration_identifier', 'set_integration_identifier', 'update_attribution',
    ]);
  });

  it('can set and clear integration identifiers through the native bridge', async () => {
    mockExecute.mockResolvedValue(success(null));

    await AppActor.instance.setIntegrationIdentifier(
      AppActorIntegrationIdentifier.AppsFlyerId,
      'af-user-123'
    );
    await AppActor.instance.setCustomIntegrationIdentifier(
      'kochava_device_id',
      'device-123'
    );
    await AppActor.instance.unsetIntegrationIdentifier(
      AppActorIntegrationIdentifier.AdjustId
    );
    await AppActor.instance.unsetCustomIntegrationIdentifier(
      'kochava_device_id'
    );

    expect(mockExecute).toHaveBeenCalledTimes(4);
    expect(mockExecute).toHaveBeenNthCalledWith(
      1,
      'set_integration_identifier',
      JSON.stringify({
        type: 'appsflyer_id',
        value: 'af-user-123',
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      2,
      'set_integration_identifier',
      JSON.stringify({
        type: 'kochava_device_id',
        value: 'device-123',
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      3,
      'set_integration_identifier',
      JSON.stringify({
        type: 'adjust_adid',
        value: null,
      })
    );
    expect(mockExecute).toHaveBeenNthCalledWith(
      4,
      'set_integration_identifier',
      JSON.stringify({
        type: 'kochava_device_id',
        value: null,
      })
    );
  });

  it('reserves separate codes for null and malformed native responses', async () => {
    mockExecute.mockResolvedValueOnce(null).mockResolvedValueOnce('[');
    await expect(AppActor.instance.getCustomerInfo()).rejects.toMatchObject({ code: 1097 });
    await expect(AppActor.instance.getCustomerInfo()).rejects.toMatchObject({ code: 1098 });
  });

  it('counts UTF-8 bytes and validates dates before serialization', async () => {
    mockExecute.mockResolvedValue(success(null));
    await AppActor.instance.setIntegrationIdentifier(AppActorIntegrationIdentifier.AppsFlyerId, '😀'.repeat(256));
    await expect(AppActor.instance.setIntegrationIdentifier(AppActorIntegrationIdentifier.AppsFlyerId, '😀'.repeat(257))).rejects.toThrow('1024 bytes');
    await expect(AppActor.instance.setAttributes({ seen: new Date(NaN) })).rejects.toThrow('Invalid Date');
    expect(() => AppActorAttributeValue.dateTime(new Date(NaN))).toThrow('Invalid Date');
  });

  it('compares distinct Unicode strings in a stable order', () => {
    const a = 'é';
    const b = 'e\u0301';
    expect(appActorModelEquals(new Set([a, b]), new Set([b, a]))).toBe(true);
    expect(appActorModelEquals(a, b)).toBe(false);
  });

  it('maps transport failures into AppActorError', async () => {
    mockExecute.mockRejectedValue(new Error('bridge exploded'));

    await expect(AppActor.instance.getCustomerInfo()).rejects.toMatchObject({
      code: 1099,
      message: 'bridge exploded',
    });
  });

  it('keeps iOS-only storefront helper behavior consistent with Flutter', async () => {
    const result = await AppActor.instance.getStorefront();
    expect(result).toBeNull();
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('dispatches receipt events from the native emitter', async () => {
    const listener = jest.fn();
    AppActor.instance.onReceiptPipelineEvent.listen(listener);

    mockNativeEventListeners[0]?.({
      name: 'receipt_pipeline_event',
      json: JSON.stringify({
        type: 'posted_ok',
        product_id: 'com.app.monthly',
        app_user_id: 'user_123',
      }),
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'posted_ok',
        productId: 'com.app.monthly',
        appUserId: 'user_123',
      })
    );
  });

  it('dispatches deferred purchase events from the native emitter', async () => {
    const listener = jest.fn();
    AppActor.instance.onDeferredPurchaseResolved.listen(listener);

    mockNativeEventListeners[0]?.({
      name: 'deferred_purchase_resolved',
      json: JSON.stringify({
        product_id: 'com.app.monthly',
        customer_info: {
          app_user_id: 'user_123',
        },
      }),
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'com.app.monthly',
        customerInfo: expect.objectContaining({
          appUserId: 'user_123',
        }),
      })
    );
  });

  it('drops malformed native events like Flutter', async () => {
    mockExecute.mockResolvedValue(success(null));

    const receiptListener = jest.fn();
    const logSpy = jest.spyOn(console, 'debug').mockImplementation(() => {});
    const invalidPayloads = ['{', '[]', 'null', '"oops"'];

    AppActor.instance.onReceiptPipelineEvent.listen(receiptListener);
    await AppActor.instance.configure('pk_test_123');

    for (const nativeListener of mockNativeEventListeners) {
      for (const invalidPayload of invalidPayloads) {
        nativeListener({
          name: 'receipt_pipeline_event',
          json: invalidPayload,
        });
        nativeListener({
          name: 'sdk_log',
          json: invalidPayload,
        });
      }
    }

    expect(receiptListener).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
    logSpy.mockRestore();
  });

  it('ignores unknown native event names without crashing the bridge', () => {
    const receiptListener = jest.fn();
    const customerListener = jest.fn();

    AppActor.instance.onReceiptPipelineEvent.listen(receiptListener);
    AppActor.instance.onCustomerInfoUpdated.listen(customerListener);

    mockNativeEventListeners[0]?.({
      name: 'totally_unknown_event',
      json: JSON.stringify({
        foo: 'bar',
      }),
    });

    expect(receiptListener).not.toHaveBeenCalled();
    expect(customerListener).not.toHaveBeenCalled();
  });

  it('surfaces sdk_log events for diagnostics listeners', async () => {
    const listener = jest.fn();
    AppActor.instance.onSdkLog.listen(listener);

    mockNativeEventListeners[0]?.({
      name: 'sdk_log',
      json: JSON.stringify({
        level: 'debug',
        message: 'purchase sync finished',
        category: 'pipeline',
        timestamp: '2026-05-16T12:00:00.000Z',
      }),
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'debug',
        message: 'purchase sync finished',
        category: 'pipeline',
        timestamp: new Date('2026-05-16T12:00:00.000Z'),
      })
    );
  });

  it('prints sdk_log events in debug mode even without a listener', async () => {
    mockExecute.mockResolvedValue(success(null));
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => {});

    await AppActor.instance.configure('pk_test_123');

    for (const nativeListener of mockNativeEventListeners) {
      nativeListener({
        name: 'sdk_log',
        json: JSON.stringify({
          level: 'debug',
          message: 'purchase sync finished',
          category: 'pipeline',
        }),
      });
    }

    expect(debugSpy).toHaveBeenCalledWith(
      '[AppActor/DEBUG] pipeline: purchase sync finished'
    );
    debugSpy.mockRestore();
  });

  it('reads iOS ASA helper values through the native bridge', async () => {
    mockExecute
      .mockResolvedValueOnce(success(3.9))
      .mockResolvedValueOnce(success(true))
      .mockResolvedValueOnce(success(false));

    await expect(
      AppActor.instance.getPendingAsaPurchaseEventCount()
    ).resolves.toBe(3);
    await expect(AppActor.instance.getAsaFirstInstallOnDevice()).resolves.toBe(
      true
    );
    await expect(AppActor.instance.getAsaFirstInstallOnAccount()).resolves.toBe(
      false
    );

    expect(
      mockExecute.mock.calls.map((call) => call[0])
    ).toEqual([
      'get_pending_asa_purchase_event_count',
      'get_asa_first_install_on_device',
      'get_asa_first_install_on_account',
    ]);
  });

  it('surfaces purchase-intent events and purchases them on iOS', async () => {
    mockExecute.mockResolvedValue(
      success({
        status: 'success',
        customer_info: {
          app_user_id: 'user_123',
        },
      })
    );

    const listener = jest.fn();
    listenForPurchaseIntents(listener);

    emitPurchaseIntent('intent_123', {
      offer_id: 'offer_123',
      offer_type: 'intro7d',
    });

    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        intentId: 'intent_123',
        productId: 'com.app.monthly',
        offerId: 'offer_123',
        offerType: 'intro7d',
      })
    );

    const result = await AppActor.instance.purchaseFromIntent(
      new AppActorPurchaseIntent(
        'intent_123',
        'com.app.monthly',
        'offer_123',
        'intro7d'
      )
    );

    expect(result.status).toBe(AppActorPurchaseStatus.Purchased);
    expect(result.customerInfo?.appUserId).toBe('user_123');
    expect(mockExecute).toHaveBeenCalledWith(
      'purchase_from_intent',
      JSON.stringify({
        intent_id: 'intent_123',
      })
    );
  });

  it('listens for purchase intents from import', () => {
    expect(importTimeNativeListeners).toHaveLength(1);
  });

  it('holds a purchase intent until the first listener and delivers it once', async () => {
    emitPurchaseIntent('intent_early', { offer_id: 'winback_1' });

    const first = jest.fn();
    listenForPurchaseIntents(first);
    expect(first).not.toHaveBeenCalled();

    await flushMicrotasks();
    expect(first).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledWith(
      expect.objectContaining({
        intentId: 'intent_early',
        productId: 'com.app.monthly',
        offerId: 'winback_1',
      })
    );

    const second = jest.fn();
    listenForPurchaseIntents(second);
    await flushMicrotasks();
    expect(second).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(1);
  });

  it('hands held purchase intents to every listener added in the same tick', async () => {
    emitPurchaseIntent('intent_early');

    const first = jest.fn();
    const second = jest.fn();
    listenForPurchaseIntents(first);
    listenForPurchaseIntents(second);
    await flushMicrotasks();

    expect(deliveredIntentIds(first)).toEqual(['intent_early']);
    expect(deliveredIntentIds(second)).toEqual(['intent_early']);
  });

  it('delivers live purchase intents without holding them', async () => {
    const first = jest.fn();
    listenForPurchaseIntents(first);

    emitPurchaseIntent('intent_live');
    expect(deliveredIntentIds(first)).toEqual(['intent_live']);

    const later = jest.fn();
    listenForPurchaseIntents(later);
    await flushMicrotasks();
    expect(later).not.toHaveBeenCalled();
    expect(deliveredIntentIds(first)).toEqual(['intent_live']);
  });

  it('holds a purchase intent that arrives between listeners for the next one', async () => {
    const removed = jest.fn();
    listenForPurchaseIntents(removed).remove();

    emitPurchaseIntent('intent_between');
    expect(removed).not.toHaveBeenCalled();

    const next = jest.fn();
    listenForPurchaseIntents(next);
    await flushMicrotasks();
    expect(deliveredIntentIds(next)).toEqual(['intent_between']);
    expect(removed).not.toHaveBeenCalled();
  });

  it('keeps holding a purchase intent when the listener is removed before it is handed over', async () => {
    emitPurchaseIntent('intent_early');

    const removed = jest.fn();
    listenForPurchaseIntents(removed).remove();
    await flushMicrotasks();
    expect(removed).not.toHaveBeenCalled();

    const next = jest.fn();
    listenForPurchaseIntents(next);
    await flushMicrotasks();
    expect(deliveredIntentIds(next)).toEqual(['intent_early']);
  });

  it('drops held purchase intents the native store has already forgotten', async () => {
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      emitPurchaseIntent('intent_stale');
      now.mockReturnValue(1_000_000 + 60_000);
      emitPurchaseIntent('intent_fresh');

      now.mockReturnValue(1_000_000 + 5 * 60 * 1000 + 1);
      const listener = jest.fn();
      listenForPurchaseIntents(listener);
      await flushMicrotasks();

      expect(deliveredIntentIds(listener)).toEqual(['intent_fresh']);
    } finally {
      now.mockRestore();
    }
  });

  it('holds at most the ten newest purchase intents, like the native store', async () => {
    for (let index = 0; index < 12; index += 1) {
      emitPurchaseIntent(`intent_${index}`);
    }

    const listener = jest.fn();
    listenForPurchaseIntents(listener);
    await flushMicrotasks();

    expect(deliveredIntentIds(listener)).toEqual(
      Array.from({ length: 10 }, (_, index) => `intent_${index + 2}`)
    );
  });

  it('drops held purchase intents on reset and those that arrive while it runs', async () => {
    emitPurchaseIntent('intent_before_reset');
    mockExecute.mockImplementation(async (method) => {
      if (method === 'reset') {
        emitPurchaseIntent('intent_during_reset');
      }
      return success(null);
    });

    await AppActor.instance.reset();

    const listener = jest.fn();
    listenForPurchaseIntents(listener);
    await flushMicrotasks();
    expect(listener).not.toHaveBeenCalled();

    emitPurchaseIntent('intent_after_reset');
    expect(deliveredIntentIds(listener)).toEqual(['intent_after_reset']);
  });

  it('keeps receiving purchase intents after a failed reset', async () => {
    mockExecute.mockRejectedValueOnce(new Error('bridge exploded'));
    await expect(AppActor.instance.reset()).rejects.toBeInstanceOf(
      AppActorError
    );

    const listener = jest.fn();
    listenForPurchaseIntents(listener);
    emitPurchaseIntent('intent_after_failed_reset');
    expect(deliveredIntentIds(listener)).toEqual([
      'intent_after_failed_reset',
    ]);
  });

  it('keeps a purchase-intent listener across reset', async () => {
    mockExecute.mockResolvedValue(success(null));
    const listener = jest.fn();
    listenForPurchaseIntents(listener);

    await AppActor.instance.reset();
    await AppActor.instance.configure('pk_test_123');
    emitPurchaseIntent('intent_after_reconfigure');

    expect(deliveredIntentIds(listener)).toEqual(['intent_after_reconfigure']);
  });

  it('delivers purchase intents to the other listeners when one throws, then rethrows', async () => {
    const rethrows: Array<() => void> = [];
    const timeoutSpy = jest
      .spyOn(globalThis, 'setTimeout')
      .mockImplementation(((callback: () => void) => {
        rethrows.push(callback);
        return 0;
      }) as never);
    try {
      emitPurchaseIntent('intent_held');
      listenForPurchaseIntents(() => {
        throw new Error('listener exploded');
      });
      const listener = jest.fn();
      listenForPurchaseIntents(listener);
      await Promise.resolve();

      emitPurchaseIntent('intent_live');

      expect(deliveredIntentIds(listener)).toEqual([
        'intent_held',
        'intent_live',
      ]);
      expect(rethrows).toHaveLength(2);
      for (const rethrow of rethrows) {
        expect(rethrow).toThrow('listener exploded');
      }
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it('throws UnsupportedError for iOS-only helpers on Android', async () => {
    (Platform as { OS: string }).OS = 'android';

    await expect(
      AppActor.instance.presentOfferCodeRedeemSheet()
    ).rejects.toBeInstanceOf(UnsupportedError);
    await expect(
      AppActor.instance.purchaseFromIntent(
        new AppActorPurchaseIntent('intent_123', 'product_123')
      )
    ).rejects.toBeInstanceOf(UnsupportedError);
  });

  it('exposes getRemoteConfigInt only for integral numbers', async () => {
    mockExecute
      .mockResolvedValueOnce(
        success({ key: 'whole', value: 5, value_type: 'number' })
      )
      .mockResolvedValueOnce(
        success({ key: 'fraction', value: 5.25, value_type: 'number' })
      );

    await expect(AppActor.instance.getRemoteConfigInt('whole')).resolves.toBe(5);
    await expect(
      AppActor.instance.getRemoteConfigInt('fraction')
    ).resolves.toBeNull();
  });

  it('keeps empty-string experiment assignments instead of treating them as null', async () => {
    mockExecute.mockResolvedValue(
      success({
        experiment_id: 'exp_empty',
        experiment_key: '',
        variant_id: 'variant_empty',
        variant_key: 'control',
        payload: 'fallback',
        value_type: 'string',
        assigned_at: '2026-05-16T12:00:00.000Z',
      })
    );

    const assignment = await AppActor.instance.getExperimentAssignment('');

    expect(assignment).toEqual(
      expect.objectContaining({
        experimentId: 'exp_empty',
        experimentKey: '',
        variantKey: 'control',
      })
    );
  });

  it('treats sync, quiet sync, and drain queue as distinct wire methods', async () => {
    mockExecute.mockResolvedValue(
      success({ app_user_id: 'user_123', active_entitlement_keys: ['premium'] })
    );

    await AppActor.instance.syncPurchases();
    await AppActor.instance.quietSyncPurchases();
    await AppActor.instance.drainReceiptQueueAndRefreshCustomer();

    expect(
      mockExecute.mock.calls.map((call) => call[0])
    ).toEqual([
      'sync_purchases',
      'quiet_sync_purchases',
      'drain_receipt_queue_and_refresh_customer',
    ]);
  });

  it('parses structured native error envelopes into AppActorError', async () => {
    mockExecute.mockResolvedValue(
      JSON.stringify({
        error: {
          code: 2005,
          message: 'Network error',
          detail: 'transient=true',
        },
      })
    );

    await expect(AppActor.instance.getCustomerInfo()).rejects.toEqual(
      expect.objectContaining({
        code: 2005,
        message: 'Network error',
        isTransient: true,
      })
    );
  });

  it('parses enriched error fields', () => {
    const error = AppActorError.fromJson({
      code: 2007,
      message: 'Rate limited',
      detail: 'httpStatus=429, transient=true',
      request_id: 'req_abc123',
      scope: 'ip',
      retry_after_seconds: 30,
    });

    expect(error.requestId).toBe('req_abc123');
    expect(error.scope).toBe('ip');
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.isTransient).toBe(true);
    expect(error.isServer).toBe(true);
    expect(error.isNetwork).toBe(false);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codeNotConfigured,
        message: 'Not configured',
      }).isNotConfigured
    ).toBe(true);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codeNetwork,
        message: 'Network',
      }).isNetwork
    ).toBe(true);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codeInvalidOffer,
        message: 'Invalid offer',
      }).isInvalidOffer
    ).toBe(true);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codePurchaseIneligible,
        message: 'Ineligible',
      }).isPurchaseIneligible
    ).toBe(true);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codePurchaseFailed,
        message: 'Purchase failed',
      }).isPurchaseFailed
    ).toBe(true);
    expect(
      AppActorError.fromJson({
        code: AppActorError.codeSignatureVerification,
        message: 'Signature failed',
      }).isSignatureVerification
    ).toBe(true);
    expect(() =>
      AppActorError.fromJson({
        message: 'Rate limited',
        retry_after_seconds: 'not_a_number',
      })
    ).toThrow('retry_after_seconds must be a number.');
  });

  it('parses ASA diagnostics, storefront, remote configs, and deferred purchase models', () => {
    const diagnostics = AppActorAsaDiagnostics.fromJson({
      attribution_completed: true,
      pending_purchase_event_count: 2,
      debug_mode: true,
      auto_track_purchases: false,
      track_in_sandbox: true,
    });
    const storefront = AppActorStorefront.fromJson({
      store: 'playStore',
      country_code: 'TR',
    });
    const remoteConfigs = AppActorRemoteConfigs.fromJson({
      items: [
        {
          key: 'headline',
          value: 'hello',
          value_type: 'string',
        },
      ],
    });
    const deferred = AppActorDeferredPurchaseEvent.fromJson({
      product_id: 'com.app.monthly',
      customer_info: {
        app_user_id: 'user_123',
      },
    });

    expect(diagnostics).toEqual(
      expect.objectContaining({
        attributionCompleted: true,
        pendingPurchaseEventCount: 2,
        debugMode: true,
        autoTrackPurchases: false,
        trackInSandbox: true,
      })
    );
    expect(storefront).toEqual(
      expect.objectContaining({
        store: AppActorStore.PlayStore,
        countryCode: 'TR',
      })
    );
    expect(remoteConfigs.get('headline')?.stringValue).toBe('hello');
    expect(deferred).toEqual(
      expect.objectContaining({
        productId: 'com.app.monthly',
        customerInfo: expect.objectContaining({
          appUserId: 'user_123',
        }),
      })
    );
  });

  it('truncates integer-semantic model fields like Flutter toInt()', () => {
    const error = AppActorError.fromJson({
      code: 2001.9,
      message: 'Not configured',
      retry_after_seconds: 3.75,
    });
    const diagnostics = AppActorAsaDiagnostics.fromJson({
      pending_purchase_event_count: 2.9,
    });
    const event = AppActorReceiptPipelineEvent.fromJson({
      retry_count: 4.8,
    });
    const balance = AppActorTokenBalance.fromJson({
      renewable: 10.9,
      non_renewable: -2.9,
      total: 8.4,
    });
    const customerInfo = AppActorCustomerInfo.fromJson({
      consumable_balances: {
        coins: 12.75,
      },
      token_balance: {
        renewable: 1.9,
        non_renewable: 2.9,
        total: 4.8,
      },
    });
    const pkg = AppActorPackage.fromJson({
      id: 'coins_100',
      package_type: 'consumable',
      product_id: 'com.app.coins100',
      price_amount_micros: 1990000.99,
      price: 1.99,
      token_amount: 100.75,
      position: 3.4,
    });

    expect(error.code).toBe(2001);
    expect(error.retryAfterSeconds).toBe(3.75);
    expect(diagnostics.pendingPurchaseEventCount).toBe(2);
    expect(event.retryCount).toBe(4);
    expect(balance).toEqual(
      expect.objectContaining({
        renewable: 10,
        nonRenewable: -2,
        total: 8,
      })
    );
    expect(customerInfo.consumableBalances?.coins).toBe(12);
    expect(customerInfo.tokenBalance).toEqual(
      expect.objectContaining({
        renewable: 1,
        nonRenewable: 2,
        total: 4,
      })
    );
    expect(pkg.priceAmountMicros).toBe(1990000);
    expect(pkg.price).toBe(1.99);
    expect(pkg.tokenAmount).toBe(100);
    expect(pkg.position).toBe(3);
  });

  it('throws for malformed scalar native payload fields like Flutter casts', async () => {
    expect(() =>
      AppActorError.fromJson({
        code: 2005,
        message: 42,
      })
    ).toThrow('message must be a string.');
    expect(() =>
      AppActorAsaDiagnostics.fromJson({
        attribution_completed: 'true',
      })
    ).toThrow('attribution_completed must be a boolean.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        app_user_id: 42,
      })
    ).toThrow('app_user_id must be a string.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        is_computed_offline: 'false',
      })
    ).toThrow('is_computed_offline must be a boolean.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        localized_price_string: 99,
      })
    ).toThrow('localized_price_string must be a string.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        store: 1,
      })
    ).toThrow('store must be a string.');
    expect(() =>
      AppActorPurchaseResult.fromJson({
        status: 1,
      })
    ).toThrow('status must be a string.');
    expect(() =>
      AppActorRemoteConfigItem.fromJson({
        key: 42,
      })
    ).toThrow('key must be a string.');
    expect(() =>
      AppActorRemoteConfigItem.fromJson({
        key: 'headline',
        value_type: 42,
      })
    ).toThrow('value_type must be a string.');
    expect(() =>
      AppActorStorefront.fromJson({
        country_code: 90,
      })
    ).toThrow('country_code must be a string.');

    mockExecute.mockResolvedValue(success(42));
    await expect(AppActor.instance.sdkVersion()).rejects.toThrow(
      'value must be a string.'
    );

    (Platform as { OS: string }).OS = 'android';
    mockExecute.mockResolvedValue(success({ value: ['in_app_products', 42] }));
    await expect(AppActor.instance.getStoreCapabilities()).rejects.toThrow(
      'value[1] must be a string.'
    );
  });

  it('throws for malformed nested model payloads like Flutter casts', () => {
    expect(() =>
      AppActorRemoteConfigs.fromJson({
        items: ['not_an_object'],
      })
    ).toThrow('items[] must be an object.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        entitlements: {
          premium: 'not_an_object',
        },
      })
    ).toThrow('premium must be an object.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        non_subscriptions: {
          coins: ['not_an_object'],
        },
      })
    ).toThrow('coins[0] must be an object.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        product_entitlements: {
          premium: 'not_a_list',
        },
      })
    ).toThrow('premium must be an array.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        consumable_balances: {
          coins: 'not_a_number',
        },
      })
    ).toThrow('consumable_balances.coins must be a number.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        consumable_balances: 'not_a_map',
      })
    ).toThrow('consumable_balances must be an object.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        product_entitlements: 'not_a_map',
      })
    ).toThrow('value must be an object.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        product_entitlements: {
          premium: ['com.app.monthly', 42],
        },
      })
    ).toThrow('premium[1] must be a string.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        active_entitlement_keys: 'premium',
      })
    ).toThrow('active_entitlement_keys must be an array.');
    expect(() =>
      AppActorCustomerInfo.fromJson({
        active_entitlement_keys: ['premium', 42],
      })
    ).toThrow('active_entitlement_keys[1] must be a string.');
    expect(() =>
      AppActorTokenBalance.fromJson({
        renewable: 'not_a_number',
      })
    ).toThrow('renewable must be a number.');
    expect(() =>
      AppActorOfferings.fromJson({
        current: 'not_an_object',
      })
    ).toThrow('current must be an object.');
    expect(() =>
      AppActorOfferings.fromJson({
        all: {
          main: {
            id: 'main',
            packages: ['not_an_object'],
          },
        },
      })
    ).toThrow('packages[] must be an object.');
    expect(() =>
      AppActorOfferings.fromJson({
        all: {
          main: {
            id: 'main',
            metadata: {
              rank: 1,
            },
          },
        },
      })
    ).toThrow('metadata.rank must be a string.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        metadata: {
          rank: 1,
        },
      })
    ).toThrow('metadata.rank must be a string.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        price_amount_micros: 'not_a_number',
      })
    ).toThrow('price_amount_micros must be a number.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        price: 'not_a_number',
      })
    ).toThrow('price must be a number.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'coins',
        product_id: 'com.app.coins',
        token_amount: 'not_a_number',
      })
    ).toThrow('token_amount must be a number.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        position: 'not_a_number',
      })
    ).toThrow('position must be a number.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'monthly',
        product_id: 'com.app.monthly',
        lookup_key: 42,
      })
    ).toThrow('lookup_key must be a string.');
  });

  it('defaults missing deferred purchase customer info like Flutter', () => {
    const event = AppActorDeferredPurchaseEvent.fromJson({
      product_id: 'com.app.monthly',
    });

    expect(event.productId).toBe('com.app.monthly');
    expect(event.customerInfo).toEqual(expect.any(AppActorCustomerInfo));
    expect(() =>
      AppActorDeferredPurchaseEvent.fromJson({
        product_id: 'com.app.monthly',
        customer_info: 'not_an_object',
      })
    ).toThrow('customer_info must be an object.');
  });

  it('parses purchase result helper flags directly', () => {
    const purchaseResult = AppActorPurchaseResult.fromJson({
      status: 'restored',
      customer_info: {
        app_user_id: 'user_123',
      },
      purchase_info: {
        store: 'appStore',
        product_id: 'com.app.monthly',
        transaction_id: 'txn_123',
        original_transaction_id: 'orig_123',
        purchase_date: '2026-05-16T12:00:00.000Z',
        is_sandbox: true,
      },
    });

    expect(purchaseResult.status).toBe(AppActorPurchaseStatus.Restored);
    expect(purchaseResult.isRestored).toBe(true);
    expect(purchaseResult.isPurchased).toBe(false);
    expect(purchaseResult.customerInfo?.appUserId).toBe('user_123');
    expect(purchaseResult.purchaseInfo).toEqual(
      expect.objectContaining({
        store: AppActorStore.AppStore,
        productId: 'com.app.monthly',
        transactionId: 'txn_123',
        originalTransactionId: 'orig_123',
        purchaseDate: '2026-05-16T12:00:00.000Z',
        isSandbox: true,
      })
    );
  });

  it('parses richer experiment assignment payloads directly', () => {
    const experiment = AppActorExperimentAssignment.fromJson({
      experiment_id: 'exp_123',
      experiment_key: 'pricing_test',
      variant_id: 'var_b',
      variant_key: 'B',
      payload: {
        paywall: 'annual_first',
        price_anchor: 59.99,
      },
      value_type: 'json',
      assigned_at: '2026-05-16T12:00:00.000Z',
    });

    expect(experiment).toEqual(
      expect.objectContaining({
        experimentId: 'exp_123',
        experimentKey: 'pricing_test',
        variantId: 'var_b',
        variantKey: 'B',
        payload: {
          paywall: 'annual_first',
          price_anchor: 59.99,
        },
        valueType: AppActorConfigValueType.Json,
        assignedAt: '2026-05-16T12:00:00.000Z',
      })
    );
  });

  it('supports direct equality checks for purchase result and experiment assignment models', () => {
    const purchaseResultA = AppActorPurchaseResult.fromJson({
      status: 'success',
      customer_info: {
        app_user_id: 'user_123',
      },
      purchase_info: {
        store: 'appStore',
        product_id: 'com.app.monthly',
        transaction_id: 'txn_123',
      },
    });
    const purchaseResultB = AppActorPurchaseResult.fromJson({
      status: 'success',
      customer_info: {
        app_user_id: 'user_123',
      },
      purchase_info: {
        store: 'appStore',
        product_id: 'com.app.monthly',
        transaction_id: 'txn_123',
      },
    });
    const experimentA = AppActorExperimentAssignment.fromJson({
      experiment_id: 'exp_123',
      experiment_key: 'pricing_test',
      variant_id: 'var_b',
      variant_key: 'B',
      payload: {
        paywall: 'annual_first',
      },
      value_type: 'json',
      assigned_at: '2026-05-16T12:00:00.000Z',
    });
    const experimentB = AppActorExperimentAssignment.fromJson({
      experiment_id: 'exp_123',
      experiment_key: 'pricing_test',
      variant_id: 'var_b',
      variant_key: 'B',
      payload: {
        paywall: 'annual_first',
      },
      value_type: 'json',
      assigned_at: '2026-05-16T12:00:00.000Z',
    });

    expect(purchaseResultA).toEqual(purchaseResultB);
    expect(experimentA).toEqual(experimentB);
  });

  it('parses verification fields on customer info and offerings', () => {
    const customerInfo = AppActorCustomerInfo.fromJson({
      app_user_id: 'user_1',
      verification: 'verified',
    });
    const entitlement = AppActorEntitlementInfo.fromJson({
      identifier: 'premium',
      is_active: true,
      active_promotional_offer_type: 'intro7d',
      active_promotional_offer_id: 'offer_123',
    });
    const offerings = AppActorOfferings.fromJson({
      all: {},
      verification: 'verifiedOnDevice',
    });

    expect(customerInfo.verification).toBe(AppActorVerificationResult.Verified);
    expect(entitlement.activePromotionalOfferType).toBe('intro7d');
    expect(entitlement.activePromotionalOfferId).toBe('offer_123');
    expect(offerings.verification).toBe(
      AppActorVerificationResult.VerifiedOnDevice
    );
  });

  it('parses promotional offer fields on subscription info', () => {
    const info = AppActorSubscriptionInfo.fromJson({
      subscription_key: 'sub_1',
      product_identifier: 'com.app.monthly',
      is_active: true,
      active_promotional_offer_type: 'winBack',
      active_promotional_offer_id: 'offer_456',
    });

    expect(info.activePromotionalOfferType).toBe('winBack');
    expect(info.activePromotionalOfferId).toBe('offer_456');
  });

  it('accepts Flutter enum-name aliases in decoded payloads', async () => {
    const pkg = AppActorPackage.fromJson({
      id: 'monthly',
      package_type: 'twoMonth',
      product_id: 'com.app.monthly',
      product_type: 'nonConsumable',
      store: 'playStore',
    });
    const entitlement = AppActorEntitlementInfo.fromJson({
      identifier: 'premium',
      is_active: true,
      ownership_type: 'familyShared',
      period_type: 'twoMonth',
      subscription_status: 'gracePeriod',
      store: 'playStore',
      cancellation_reason: 'customerCancelled',
    });
    const subscription = AppActorSubscriptionInfo.fromJson({
      subscription_key: 'premium_monthly',
      product_identifier: 'com.app.monthly',
      store: 'playStore',
      period_type: 'sixMonth',
      cancellation_reason: 'developerCancelled',
    });

    (Platform as { OS: string }).OS = 'android';
    mockExecute.mockResolvedValue(
      success({ value: ['inAppProducts', 'purchaseHistory'] })
    );
    const capabilities = await AppActor.instance.getStoreCapabilities();

    expect(pkg.packageType).toBe(AppActorPackageType.TwoMonth);
    expect(pkg.productType).toBe(AppActorProductType.NonConsumable);
    expect(pkg.store).toBe(AppActorStore.PlayStore);
    expect(entitlement.ownershipType).toBe('family_shared');
    expect(entitlement.periodType).toBe('two_month');
    expect(entitlement.subscriptionStatus).toBe('grace_period');
    expect(entitlement.store).toBe(AppActorStore.PlayStore);
    expect(entitlement.cancellationReason).toBe('customer_cancelled');
    expect(subscription.store).toBe(AppActorStore.PlayStore);
    expect(subscription.periodType).toBe('six_month');
    expect(subscription.cancellationReason).toBe('developer_cancelled');
    expect(capabilities).toEqual(
      new Set([
        AppActorStoreCapability.InAppProducts,
        AppActorStoreCapability.PurchaseHistory,
      ])
    );
  });

  it('exports public wireValue/fromString-style enum helpers', () => {
    expect(appActorStoreWireValue(AppActorStore.PlayStore)).toBe('play_store');
    expect(appActorStoreFromString('playStore')).toBe(AppActorStore.PlayStore);
    expect(appActorPackageTypeWireValue(AppActorPackageType.TwoMonth)).toBe(
      'two_month'
    );
    expect(appActorPackageTypeFromString('twoMonth')).toBe(
      AppActorPackageType.TwoMonth
    );
    expect(
      appActorStoreCapabilityWireValue(AppActorStoreCapability.Storefront)
    ).toBe('storefront');
    expect(appActorStoreCapabilityFromString('purchaseHistory')).toBe(
      AppActorStoreCapability.PurchaseHistory
    );
    expect(appActorStoreCapabilityFromString(null)).toBeNull();
    expect(
      appActorSubscriptionReplacementModeFromString('chargeFullPrice')
    ).toBe(AppActorSubscriptionReplacementMode.ChargeFullPrice);
    expect(appActorSubscriptionReplacementModeFromString(null)).toBeNull();
    expect(appActorIntegrationIdentifierFromString('appsFlyerId')).toBe(
      AppActorIntegrationIdentifier.AppsFlyerId
    );
    expect(appActorIntegrationIdentifierFromString(null)).toBeNull();
    expect(
      appActorAttributionProviderWireValue(AppActorAttributionProvider.GoogleAds)
    ).toBe('google_ads');
    expect(appActorAttributionProviderFromString('appleSearchAds')).toBe(
      AppActorAttributionProvider.AppleSearchAds
    );
    expect(appActorAttributionProviderFromString(null)).toBeNull();
    expect(appActorAttributionStatusFromString('nonOrganic')).toBe(
      AppActorAttributionStatus.NonOrganic
    );
    expect(appActorAttributionStatusFromString('unexpected')).toBeNull();
    expect(appActorAttributionStatusFromString(null)).toBeNull();
    expect(appActorPurchaseStatusFromString('success')).toBe(
      AppActorPurchaseStatus.Purchased
    );
    expect(
      appActorVerificationResultWireValue(
        AppActorVerificationResult.VerifiedOnDevice
      )
    ).toBe('verifiedOnDevice');
    expect(
      appActorVerificationResultIsVerified(AppActorVerificationResult.Verified)
    ).toBe(true);
    expect(
      appActorVerificationResultIsVerified(
        AppActorVerificationResult.VerifiedOnDevice
      )
    ).toBe(true);
    expect(
      appActorVerificationResultIsVerified(AppActorVerificationResult.Failed)
    ).toBe(false);
    expect(
      appActorVerificationResultIsVerified(
        AppActorVerificationResult.NotRequested
      )
    ).toBe(false);
  });

  it('defaults missing value_type fields to string like Flutter', () => {
    const experiment = AppActorExperimentAssignment.fromJson({
      experiment_id: 'exp_123',
      experiment_key: 'pricing_test',
      variant_id: 'var_b',
      variant_key: 'B',
      payload: 'hero_copy',
    });
    const remoteConfig = AppActorRemoteConfigItem.fromJson({
      key: 'headline',
      value: 'hello',
    });

    expect(experiment.valueType).toBe(AppActorConfigValueType.String);
    expect(remoteConfig.valueType).toBe(AppActorConfigValueType.String);
  });

  it('offers value-style equality helpers for public models', () => {
    const firstCustomer = AppActorCustomerInfo.fromJson({
      app_user_id: 'user_123',
      active_entitlement_keys: ['premium', 'plus'],
      token_balance: {
        renewable: 5,
        non_renewable: 2,
        total: 7,
      },
    });
    const sameCustomer = AppActorCustomerInfo.fromJson({
      app_user_id: 'user_123',
      active_entitlement_keys: ['plus', 'premium'],
      token_balance: {
        renewable: 5,
        non_renewable: 2,
        total: 7,
      },
    });
    const differentCustomer = AppActorCustomerInfo.fromJson({
      app_user_id: 'user_123',
      active_entitlement_keys: ['basic'],
      token_balance: {
        renewable: 5,
        non_renewable: 2,
        total: 7,
      },
    });

    expect(firstCustomer.equals(sameCustomer)).toBe(true);
    expect(appActorModelEquals(firstCustomer, sameCustomer)).toBe(true);
    expect(firstCustomer.equals(differentCustomer)).toBe(false);
    expect(
      new AppActorExperimentAssignment(
        'exp',
        'pricing',
        'variant',
        'A',
        { headline: 'A' },
        AppActorConfigValueType.Json,
        '2026-05-16T12:00:00.000Z'
      ).equals(
        new AppActorExperimentAssignment(
          'exp',
          'pricing',
          'variant',
          'A',
          { headline: 'A' },
          AppActorConfigValueType.Json,
          '2026-05-16T12:00:00.000Z'
        )
      )
    ).toBe(true);
    expect(
      testPackage({ offeringId: 'default' }).equals(
        testPackage({ offeringId: 'default' })
      )
    ).toBe(true);
  });

  it('matches Flutter validation for custom integration identifier types and values', async () => {
    await expect(
      AppActor.instance.setCustomIntegrationIdentifier('appactor.foo', 'abc')
    ).rejects.toThrow(
      'Integration identifier type cannot start with "appactor.".'
    );

    await expect(
      AppActor.instance.setCustomIntegrationIdentifier('x'.repeat(65), 'abc')
    ).rejects.toThrow(
      'Integration identifier type can contain at most 64 characters.'
    );

    await expect(
      AppActor.instance.setIntegrationIdentifier(
        AppActorIntegrationIdentifier.BranchId,
        '   '
      )
    ).rejects.toThrow(
      'Integration identifier value must not be empty or padded with whitespace.'
    );

    await expect(
      AppActor.instance.setIntegrationIdentifier(
        AppActorIntegrationIdentifier.OneSignalPlayerId,
        'x'.repeat(1025)
      )
    ).rejects.toThrow(
      'Integration identifier value must be at most 1024 bytes.'
    );
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('blocks direct AppActor instantiation outside the singleton', () => {
    const AppActorConstructor =
      AppActor as unknown as new (...args: unknown[]) => AppActor;

    expect(() => new AppActorConstructor()).toThrow(
      'AppActor cannot be instantiated directly. Use AppActor.instance.'
    );
  });

  it('parses and normalizes lookup_key on AppActorPackage without fallbacks', () => {
    const valid = AppActorPackage.fromJson({
      id: 'pkg_annual',
      package_type: 'annual',
      product_id: 'com.app.annual',
      lookup_key: 'pro_annual',
    });
    const padded = AppActorPackage.fromJson({
      id: 'pkg_monthly',
      package_type: 'monthly',
      product_id: 'com.app.monthly',
      lookup_key: '  \tpro_monthly\n  ',
    });
    const explicitNull = AppActorPackage.fromJson({
      id: 'pkg_null',
      package_type: 'weekly',
      product_id: 'com.app.weekly',
      lookup_key: null,
    });
    const omitted = AppActorPackage.fromJson({
      id: 'pkg_omitted',
      package_type: 'lifetime',
      product_id: 'com.app.lifetime',
    });
    const empty = AppActorPackage.fromJson({
      id: 'pkg_empty',
      package_type: 'monthly',
      product_id: 'com.app.empty',
      lookup_key: '',
    });
    const blank = AppActorPackage.fromJson({
      id: 'pkg_blank',
      package_type: 'annual',
      product_id: 'com.app.blank',
      lookup_key: '   \t\r\n  ',
    });

    expect(valid.lookupKey).toBe('pro_annual');
    expect(padded.lookupKey).toBe('pro_monthly');
    expect(explicitNull.lookupKey).toBeUndefined();
    expect(omitted.lookupKey).toBeUndefined();
    expect(empty.lookupKey).toBeUndefined();
    expect(blank.lookupKey).toBeUndefined();
  });

  it('preserves AppActorPackage positional constructor backward compatibility and normalizes lookupKey', () => {
    const minimal = new AppActorPackage(
      'monthly',
      AppActorPackageType.Monthly,
      'com.app.monthly'
    );
    const legacy20Args = new AppActorPackage(
      'monthly',
      AppActorPackageType.Monthly,
      'com.app.monthly',
      'store.monthly',
      AppActorProductType.Subscription,
      AppActorStore.AppStore,
      'base_plan',
      'offer_1',
      '$9.99',
      9990000,
      9.99,
      'USD',
      'Monthly',
      'Pro Monthly',
      'Billed monthly',
      { badge: 'popular' },
      0,
      1,
      'srv_1',
      'off_default'
    );
    const withLookupKey = new AppActorPackage(
      'monthly',
      AppActorPackageType.Monthly,
      'com.app.monthly',
      'store.monthly',
      AppActorProductType.Subscription,
      AppActorStore.AppStore,
      'base_plan',
      'offer_1',
      '$9.99',
      9990000,
      9.99,
      'USD',
      'Monthly',
      'Pro Monthly',
      'Billed monthly',
      { badge: 'popular' },
      0,
      1,
      'srv_1',
      'off_default',
      '  pro_monthly  '
    );
    const withBlankLookupKey = new AppActorPackage(
      'monthly',
      AppActorPackageType.Monthly,
      'com.app.monthly',
      'store.monthly',
      AppActorProductType.Subscription,
      AppActorStore.AppStore,
      'base_plan',
      'offer_1',
      '$9.99',
      9990000,
      9.99,
      'USD',
      'Monthly',
      'Pro Monthly',
      'Billed monthly',
      { badge: 'popular' },
      0,
      1,
      'srv_1',
      'off_default',
      '   '
    );

    expect(minimal.lookupKey).toBeUndefined();
    expect(legacy20Args.offeringId).toBe('off_default');
    expect(legacy20Args.lookupKey).toBeUndefined();
    expect(withLookupKey.offeringId).toBe('off_default');
    expect(withLookupKey.lookupKey).toBe('pro_monthly');
    expect(withBlankLookupKey.lookupKey).toBeUndefined();

    expect(legacy20Args.equals(withBlankLookupKey)).toBe(true);
    expect(legacy20Args.equals(withLookupKey)).toBe(false);
    expect(
      testPackage({ lookupKey: 'pro_monthly' }).equals(
        testPackage({ lookupKey: '  pro_monthly  ' })
      )
    ).toBe(true);
    expect(
      testPackage({ lookupKey: 'pro_monthly' }).equals(
        testPackage({ lookupKey: 'pro_annual' })
      )
    ).toBe(false);

    // Purchase params stay limited to bridge purchase parameters.
    expect(withLookupKey.toPurchaseParams()).toEqual({
      package_id: 'monthly',
      store_product_id: 'store.monthly',
      product_id: 'com.app.monthly',
      product_type: 'subscription',
      store: 'app_store',
      base_plan_id: 'base_plan',
      offer_id: 'offer_1',
      offering_id: 'off_default',
    });
    expect(withLookupKey.toJson()).toEqual(withLookupKey.toPurchaseParams());
  });

  it('enforces strict exact-match lookup in AppActorOffering.packageForLookupKey without fallbacks', () => {
    const monthly = testPackage({
      id: 'monthly',
      packageType: AppActorPackageType.Monthly,
      productId: 'com.app.monthly',
      lookupKey: 'plan_monthly',
    });
    const annual = testPackage({
      id: 'annual',
      packageType: AppActorPackageType.Annual,
      productId: 'com.app.annual',
      lookupKey: 'plan_annual',
    });
    const keyless = testPackage({
      id: 'lifetime',
      packageType: AppActorPackageType.Lifetime,
      productId: 'com.app.lifetime',
    });
    const offering = new AppActorOffering(
      'off_main',
      'Main',
      true,
      'default',
      undefined,
      [monthly, annual, keyless]
    );

    expect(offering.packageForLookupKey('plan_monthly')).toBe(monthly);
    expect(offering.packageForLookupKey('plan_annual')).toBe(annual);

    // Rejects empty, blank, whitespace-padded, wrong-case, and unmatched keys.
    expect(offering.packageForLookupKey('')).toBeUndefined();
    expect(offering.packageForLookupKey('   ')).toBeUndefined();
    expect(offering.packageForLookupKey('\t\n')).toBeUndefined();
    expect(offering.packageForLookupKey(' plan_monthly')).toBeUndefined();
    expect(offering.packageForLookupKey('plan_monthly ')).toBeUndefined();
    expect(offering.packageForLookupKey(' plan_monthly ')).toBeUndefined();
    expect(offering.packageForLookupKey('\tplan_annual\n')).toBeUndefined();
    expect(offering.packageForLookupKey('PLAN_MONTHLY')).toBeUndefined();
    expect(offering.packageForLookupKey('Plan_Annual')).toBeUndefined();
    expect(offering.packageForLookupKey('nonexistent')).toBeUndefined();

    // Never falls back to id, packageType, productId, or first package.
    expect(offering.packageForLookupKey('monthly')).toBeUndefined();
    expect(offering.packageForLookupKey('annual')).toBeUndefined();
    expect(offering.packageForLookupKey('lifetime')).toBeUndefined();
    expect(offering.packageForLookupKey('com.app.monthly')).toBeUndefined();
    expect(offering.packageForLookupKey('com.app.lifetime')).toBeUndefined();

    // Empty offerings also return undefined.
    const emptyOffering = new AppActorOffering('off_empty', 'Empty');
    expect(emptyOffering.packageForLookupKey('plan_monthly')).toBeUndefined();
  });

  it('never falls back on legacy keyless offerings JSON payloads', () => {
    const offering = AppActorOffering.fromJson({
      id: 'off_legacy',
      display_name: 'Legacy',
      is_current: true,
      lookup_key: 'default',
      packages: [
        {
          id: 'monthly',
          package_type: 'monthly',
          product_id: 'com.app.monthly',
        },
        {
          id: 'annual',
          package_type: 'annual',
          product_id: 'com.app.annual',
          lookup_key: null,
        },
      ],
    });

    expect(offering.packages[0]?.lookupKey).toBeUndefined();
    expect(offering.packages[1]?.lookupKey).toBeUndefined();
    expect(offering.packageForLookupKey('monthly')).toBeUndefined();
    expect(offering.packageForLookupKey('annual')).toBeUndefined();
    expect(offering.packageForLookupKey('com.app.monthly')).toBeUndefined();
    expect(offering.packageForLookupKey('com.app.annual')).toBeUndefined();
    expect(offering.packageForLookupKey('')).toBeUndefined();
    expect(offering.packageForLookupKey('   ')).toBeUndefined();

    // Existing id and packageType lookups continue working independently.
    expect(offering.package('monthly')?.id).toBe('monthly');
    expect(offering.packageFor(AppActorPackageType.Annual)?.id).toBe('annual');
  });

  it('carries package lookup_key end-to-end through getOfferings and getCachedOfferings', async () => {
    const wireOfferings = {
      current: {
        id: 'off_1',
        display_name: 'Default',
        is_current: true,
        lookup_key: 'default',
        packages: [
          {
            id: 'pkg_1',
            package_type: 'annual',
            product_id: 'com.app.annual',
            lookup_key: 'pro_annual',
            offering_id: 'off_1',
          },
          {
            id: 'pkg_2',
            package_type: 'monthly',
            product_id: 'com.app.monthly',
            lookup_key: '  pro_monthly  ',
            offering_id: 'off_1',
          },
          {
            id: 'pkg_3',
            package_type: 'weekly',
            product_id: 'com.app.weekly',
            lookup_key: null,
            offering_id: 'off_1',
          },
          {
            id: 'pkg_4',
            package_type: 'lifetime',
            product_id: 'com.app.lifetime',
            offering_id: 'off_1',
          },
        ],
      },
      all: {
        off_1: {
          id: 'off_1',
          display_name: 'Default',
          is_current: true,
          lookup_key: 'default',
          packages: [
            {
              id: 'pkg_1',
              package_type: 'annual',
              product_id: 'com.app.annual',
              lookup_key: 'pro_annual',
              offering_id: 'off_1',
            },
            {
              id: 'pkg_2',
              package_type: 'monthly',
              product_id: 'com.app.monthly',
              lookup_key: '  pro_monthly  ',
              offering_id: 'off_1',
            },
            {
              id: 'pkg_3',
              package_type: 'weekly',
              product_id: 'com.app.weekly',
              lookup_key: null,
              offering_id: 'off_1',
            },
            {
              id: 'pkg_4',
              package_type: 'lifetime',
              product_id: 'com.app.lifetime',
              offering_id: 'off_1',
            },
          ],
        },
      },
      product_entitlements: {},
      verification: 'verified',
    };

    mockExecute
      .mockResolvedValueOnce(success(wireOfferings))
      .mockResolvedValueOnce(success(wireOfferings));

    const liveOfferings = await AppActor.instance.getOfferings();
    const cachedOfferings = await AppActor.instance.getCachedOfferings();

    for (const offerings of [liveOfferings, cachedOfferings]) {
      expect(offerings).not.toBeNull();
      const current = offerings!.current!;
      expect(current.packages.map((pkg) => pkg.lookupKey)).toEqual([
        'pro_annual',
        'pro_monthly',
        undefined,
        undefined,
      ]);
      expect(current.packageForLookupKey('pro_annual')?.id).toBe('pkg_1');
      expect(current.packageForLookupKey('pro_monthly')?.id).toBe('pkg_2');
      expect(current.packageForLookupKey('  pro_monthly  ')).toBeUndefined();
      expect(current.packageForLookupKey('pkg_3')).toBeUndefined();
      expect(current.packageForLookupKey('pkg_4')).toBeUndefined();
      expect(current.packageForLookupKey('weekly')).toBeUndefined();
      expect(current.packageForLookupKey('com.app.lifetime')).toBeUndefined();
      expect(
        offerings!.getOffering('default')?.packageForLookupKey('pro_annual')?.id
      ).toBe('pkg_1');
    }

    expect(mockExecute.mock.calls.map((call) => call[0])).toEqual([
      'get_offerings',
      'get_cached_offerings',
    ]);
  });

  it('parses queued purchase status and purchaseInfo quantity end-to-end', async () => {
    mockExecute.mockResolvedValueOnce(
      success({
        status: 'queued',
        customer_info: {
          app_user_id: 'user_queued',
          active_entitlement_keys: ['premium'],
        },
        purchase_info: {
          store: 'app_store',
          product_id: 'com.app.coins100',
          transaction_id: 'txn_q_1',
          original_transaction_id: 'orig_q_1',
          purchase_date: '2026-12-08T10:00:00.000Z',
          is_sandbox: true,
          quantity: 3,
        },
      })
    );

    const result = await AppActor.instance.purchasePackage(testPackage(), {
      quantity: 3,
    });

    expect(result.status).toBe(AppActorPurchaseStatus.Queued);
    expect(result.isQueued).toBe(true);
    expect(result.isPurchased).toBe(false);
    expect(result.isPending).toBe(false);
    expect(result.isCancelled).toBe(false);
    expect(result.isRestored).toBe(false);
    expect(result.customerInfo?.appUserId).toBe('user_queued');
    expect(result.purchaseInfo?.quantity).toBe(3);

    expect(appActorPurchaseStatusWireValue(AppActorPurchaseStatus.Queued)).toBe(
      'queued'
    );
    expect(appActorPurchaseStatusFromString('queued')).toBe(
      AppActorPurchaseStatus.Queued
    );

    const defaultQty = AppActorPurchaseInfo.fromJson({
      store: 'play_store',
      product_id: 'com.app.monthly',
    });
    expect(defaultQty.quantity).toBe(1);

    const truncatedQty = AppActorPurchaseInfo.fromJson({
      store: 'app_store',
      product_id: 'com.app.coins',
      quantity: 2.9,
    });
    expect(truncatedQty.quantity).toBe(2);

    expect(() =>
      AppActorPurchaseInfo.fromJson({
        store: 'app_store',
        product_id: 'com.app.coins',
        quantity: 'three',
      })
    ).toThrow('quantity must be a number.');

    const queuedWithoutInfo = AppActorPurchaseResult.fromJson({
      status: 'queued',
    });
    expect(queuedWithoutInfo.isQueued).toBe(true);
    expect(queuedWithoutInfo.customerInfo).toBeUndefined();
    expect(queuedWithoutInfo.purchaseInfo).toBeUndefined();
  });

  it('parses paused and on_hold subscription statuses', () => {
    expect(
      appActorSubscriptionStatusWireValue(AppActorSubscriptionStatus.Paused)
    ).toBe('paused');
    expect(
      appActorSubscriptionStatusWireValue(AppActorSubscriptionStatus.OnHold)
    ).toBe('on_hold');
    expect(appActorSubscriptionStatusFromString('paused')).toBe(
      AppActorSubscriptionStatus.Paused
    );
    expect(appActorSubscriptionStatusFromString('on_hold')).toBe(
      AppActorSubscriptionStatus.OnHold
    );
    expect(appActorSubscriptionStatusFromString('onHold')).toBe(
      AppActorSubscriptionStatus.OnHold
    );

    const pausedEntitlement = AppActorEntitlementInfo.fromJson({
      identifier: 'premium',
      is_active: false,
      subscription_status: 'paused',
    });
    const onHoldEntitlement = AppActorEntitlementInfo.fromJson({
      identifier: 'premium',
      is_active: false,
      subscription_status: 'on_hold',
    });
    const camelOnHoldEntitlement = AppActorEntitlementInfo.fromJson({
      identifier: 'premium',
      is_active: false,
      subscription_status: 'onHold',
    });

    expect(pausedEntitlement.subscriptionStatus).toBe(
      AppActorSubscriptionStatus.Paused
    );
    expect(onHoldEntitlement.subscriptionStatus).toBe(
      AppActorSubscriptionStatus.OnHold
    );
    expect(camelOnHoldEntitlement.subscriptionStatus).toBe(
      AppActorSubscriptionStatus.OnHold
    );
  });

  it('aligns AppActorOfferings.all and offering(keyOrId) with offeringKey-keyed maps', () => {
    const offerings = AppActorOfferings.fromJson({
      current: {
        id: 'off_uuid_main',
        display_name: 'Main',
        is_current: true,
        lookup_key: 'default',
        packages: [],
      },
      all: {
        default: {
          id: 'off_uuid_main',
          display_name: 'Main',
          is_current: true,
          lookup_key: 'default',
          packages: [],
        },
        onboarding: {
          id: 'off_uuid_onboard',
          display_name: 'Onboarding',
          is_current: false,
          lookup_key: 'onboarding',
          packages: [],
        },
        off_uuid_nokey: {
          id: 'off_uuid_nokey',
          display_name: 'No Key',
          is_current: false,
          packages: [],
        },
      },
      product_entitlements: {},
      verification: 'verified',
    });

    // Direct lookup by offeringKey
    expect(offerings.all.onboarding?.id).toBe('off_uuid_onboard');
    expect(offerings.offering('onboarding')?.id).toBe('off_uuid_onboard');
    expect(offerings.getOffering('onboarding')?.id).toBe('off_uuid_onboard');

    // Fallback scan by backend id when all is keyed by offeringKey
    expect(offerings.offering('off_uuid_onboard')?.offeringKey).toBe(
      'onboarding'
    );
    expect(offerings.offering('off_uuid_main')?.offeringKey).toBe('default');
    expect(offerings.offering('off_uuid_nokey')?.id).toBe('off_uuid_nokey');

    // Legacy id-keyed map still resolves by offeringKey via fallback scan
    const legacyOfferings = AppActorOfferings.fromJson({
      all: {
        off_legacy_1: {
          id: 'off_legacy_1',
          display_name: 'Legacy',
          is_current: true,
          lookup_key: 'promo_paywall',
          packages: [],
        },
      },
    });
    expect(legacyOfferings.offering('off_legacy_1')?.id).toBe('off_legacy_1');
    expect(legacyOfferings.offering('promo_paywall')?.id).toBe('off_legacy_1');
    expect(legacyOfferings.getOffering('promo_paywall')?.id).toBe(
      'off_legacy_1'
    );
    expect(legacyOfferings.getOffering('off_legacy_1')).toBeUndefined();

    // Prototype keys do not leak
    expect(offerings.offering('toString')).toBeUndefined();
    expect(offerings.getOffering('toString')).toBeUndefined();
  });

  it('normalizes package offer enums and wire helpers across iOS and Android variants', () => {
    expect(
      appActorSubscriptionPeriodUnitWireValue(
        AppActorSubscriptionPeriodUnit.Month
      )
    ).toBe('month');
    expect(appActorSubscriptionPeriodUnitFromString('day')).toBe(
      AppActorSubscriptionPeriodUnit.Day
    );
    expect(appActorSubscriptionPeriodUnitFromString('WEEK')).toBe(
      AppActorSubscriptionPeriodUnit.Week
    );
    expect(appActorSubscriptionPeriodUnitFromString('year')).toBe(
      AppActorSubscriptionPeriodUnit.Year
    );
    expect(appActorSubscriptionPeriodUnitFromString('decade')).toBe(
      AppActorSubscriptionPeriodUnit.Unknown
    );

    expect(
      appActorSubscriptionOfferTypeWireValue(
        AppActorSubscriptionOfferType.WinBack
      )
    ).toBe('winBack');
    expect(appActorSubscriptionOfferTypeFromString('introductory')).toBe(
      AppActorSubscriptionOfferType.Introductory
    );
    expect(appActorSubscriptionOfferTypeFromString('promotional')).toBe(
      AppActorSubscriptionOfferType.Promotional
    );
    expect(appActorSubscriptionOfferTypeFromString('winBack')).toBe(
      AppActorSubscriptionOfferType.WinBack
    );
    expect(appActorSubscriptionOfferTypeFromString('win_back')).toBe(
      AppActorSubscriptionOfferType.WinBack
    );
    expect(appActorSubscriptionOfferTypeFromString('custom')).toBe(
      AppActorSubscriptionOfferType.Unknown
    );

    expect(
      appActorOfferPaymentModeWireValue(AppActorOfferPaymentMode.FreeTrial)
    ).toBe('freeTrial');
    expect(appActorOfferPaymentModeFromString('freeTrial')).toBe(
      AppActorOfferPaymentMode.FreeTrial
    );
    expect(appActorOfferPaymentModeFromString('free_trial')).toBe(
      AppActorOfferPaymentMode.FreeTrial
    );
    expect(appActorOfferPaymentModeFromString('payAsYouGo')).toBe(
      AppActorOfferPaymentMode.PayAsYouGo
    );
    expect(appActorOfferPaymentModeFromString('pay_as_you_go')).toBe(
      AppActorOfferPaymentMode.PayAsYouGo
    );
    expect(appActorOfferPaymentModeFromString('discounted_recurring')).toBe(
      AppActorOfferPaymentMode.PayAsYouGo
    );
    expect(appActorOfferPaymentModeFromString('payUpFront')).toBe(
      AppActorOfferPaymentMode.PayUpFront
    );
    expect(appActorOfferPaymentModeFromString('pay_up_front')).toBe(
      AppActorOfferPaymentMode.PayUpFront
    );
    expect(appActorOfferPaymentModeFromString('single_payment')).toBe(
      AppActorOfferPaymentMode.PayUpFront
    );
    expect(appActorOfferPaymentModeFromString('unknown_mode')).toBe(
      AppActorOfferPaymentMode.Unknown
    );

    expect(
      appActorRecurrenceModeWireValue(AppActorRecurrenceMode.FiniteRecurring)
    ).toBe('finite_recurring');
    expect(appActorRecurrenceModeFromString('infinite_recurring')).toBe(
      AppActorRecurrenceMode.InfiniteRecurring
    );
    expect(appActorRecurrenceModeFromString('infiniteRecurring')).toBe(
      AppActorRecurrenceMode.InfiniteRecurring
    );
    expect(appActorRecurrenceModeFromString('finite_recurring')).toBe(
      AppActorRecurrenceMode.FiniteRecurring
    );
    expect(appActorRecurrenceModeFromString('non_recurring')).toBe(
      AppActorRecurrenceMode.NonRecurring
    );
    expect(appActorRecurrenceModeFromString('unexpected')).toBe(
      AppActorRecurrenceMode.Unknown
    );
  });

  it('deserializes iOS AppActorPackage offer metadata and evaluates hasFreeTrial', () => {
    const iosTrialPkg = AppActorPackage.fromJson({
      id: 'pkg_ios_annual',
      package_type: 'annual',
      product_id: 'com.app.pro.annual',
      product_type: 'subscription',
      store: 'app_store',
      localized_price_string: '$59.99',
      price: 59.99,
      currency_code: 'USD',
      subscription_group_id: '21482910',
      subscription_period: { value: 1, unit: 'year' },
      introductory_offer: {
        type: 'introductory',
        payment_mode: 'freeTrial',
        price: 0,
        localized_price_string: '$0.00',
        period: { value: 7, unit: 'day' },
        period_count: 1,
      },
      is_eligible_for_intro_offer: true,
      promotional_offers: [
        {
          id: 'summer_50',
          type: 'promotional',
          payment_mode: 'payAsYouGo',
          price: 4.99,
          localized_price_string: '$4.99',
          period: { value: 1, unit: 'month' },
          period_count: 3,
        },
        {
          id: 'comeback_2026',
          type: 'win_back',
          payment_mode: 'pay_up_front',
          price: 29.99,
          localized_price_string: '$29.99',
          period: { value: 6, unit: 'month' },
          period_count: 1,
        },
      ],
    });

    expect(iosTrialPkg.subscriptionGroupId).toBe('21482910');
    expect(iosTrialPkg.subscriptionPeriod).toEqual(
      new AppActorSubscriptionPeriod(1, AppActorSubscriptionPeriodUnit.Year)
    );
    expect(iosTrialPkg.isEligibleForIntroOffer).toBe(true);
    expect(iosTrialPkg.hasFreeTrial).toBe(true);
    expect(iosTrialPkg.introductoryOffer).toEqual(
      new AppActorSubscriptionOffer(
        null,
        AppActorSubscriptionOfferType.Introductory,
        AppActorOfferPaymentMode.FreeTrial,
        0,
        '$0.00',
        new AppActorSubscriptionPeriod(7, AppActorSubscriptionPeriodUnit.Day),
        1
      )
    );
    expect(iosTrialPkg.introductoryOffer?.isFreeTrial).toBe(true);
    expect(iosTrialPkg.promotionalOffers).toHaveLength(2);
    expect(iosTrialPkg.promotionalOffers[0]).toEqual(
      new AppActorSubscriptionOffer(
        'summer_50',
        AppActorSubscriptionOfferType.Promotional,
        AppActorOfferPaymentMode.PayAsYouGo,
        4.99,
        '$4.99',
        new AppActorSubscriptionPeriod(1, AppActorSubscriptionPeriodUnit.Month),
        3
      )
    );
    expect(iosTrialPkg.promotionalOffers[1]).toEqual(
      new AppActorSubscriptionOffer(
        'comeback_2026',
        AppActorSubscriptionOfferType.WinBack,
        AppActorOfferPaymentMode.PayUpFront,
        29.99,
        '$29.99',
        new AppActorSubscriptionPeriod(6, AppActorSubscriptionPeriodUnit.Month),
        1
      )
    );
    expect(iosTrialPkg.pricingPhases).toEqual([]);

    // Ineligible user does not have an eligible free trial on iOS
    const iosIneligiblePkg = AppActorPackage.fromJson({
      id: 'pkg_ios_annual',
      package_type: 'annual',
      product_id: 'com.app.pro.annual',
      subscription_period: { value: 1, unit: 'year' },
      introductory_offer: {
        type: 'introductory',
        payment_mode: 'freeTrial',
        price: 0,
        localized_price_string: '$0.00',
        period: { value: 7, unit: 'day' },
        period_count: 1,
      },
      is_eligible_for_intro_offer: false,
    });
    expect(iosIneligiblePkg.isEligibleForIntroOffer).toBe(false);
    expect(iosIneligiblePkg.hasFreeTrial).toBe(false);

    // Discounted paid intro offer is not a free trial
    const iosPaidIntroPkg = AppActorPackage.fromJson({
      id: 'pkg_ios_intro_discount',
      package_type: 'monthly',
      product_id: 'com.app.pro.monthly',
      introductory_offer: {
        type: 'introductory',
        payment_mode: 'payAsYouGo',
        price: 1.99,
        localized_price_string: '$1.99',
        period: { value: 1, unit: 'month' },
        period_count: 3,
      },
      is_eligible_for_intro_offer: true,
    });
    expect(iosPaidIntroPkg.hasFreeTrial).toBe(false);

    // Legacy package JSON without new metadata keeps safe defaults
    const barePkg = AppActorPackage.fromJson({
      id: 'pkg_bare',
      package_type: 'lifetime',
      product_id: 'com.app.lifetime',
    });
    expect(barePkg.subscriptionGroupId).toBeNull();
    expect(barePkg.subscriptionPeriod).toBeNull();
    expect(barePkg.introductoryOffer).toBeNull();
    expect(barePkg.isEligibleForIntroOffer).toBe(false);
    expect(barePkg.promotionalOffers).toEqual([]);
    expect(barePkg.pricingPhases).toEqual([]);
    expect(barePkg.hasFreeTrial).toBe(false);
  });

  it('deserializes Android AppActorPackage pricing phases and introductory offer', () => {
    const androidTrialPkg = AppActorPackage.fromJson({
      id: 'pkg_trial_monthly',
      package_type: 'monthly',
      product_id: 'com.appactor.pro.monthly',
      product_type: 'subscription',
      store: 'play_store',
      base_plan_id: 'monthly001',
      offer_id: 'trial7d',
      localized_price_string: '$9.99',
      price: 9.99,
      currency_code: 'USD',
      subscription_period: { value: 1, unit: 'month' },
      introductory_offer: {
        id: 'trial7d',
        type: 'introductory',
        payment_mode: 'freeTrial',
        price: 0.0,
        localized_price_string: '$0.00',
        period: { value: 7, unit: 'day' },
        period_count: 1,
      },
      is_eligible_for_intro_offer: true,
      promotional_offers: [],
      pricing_phases: [
        {
          billing_period: 'P7D',
          formatted_price: '$0.00',
          price_amount_micros: 0,
          currency_code: 'USD',
          billing_cycle_count: 1,
          recurrence_mode: 'finite_recurring',
          period: { value: 7, unit: 'day' },
          is_free_trial: true,
          payment_mode: 'free_trial',
        },
        {
          billing_period: 'P1M',
          formatted_price: '$9.99',
          price_amount_micros: 9990000,
          currency_code: 'USD',
          billing_cycle_count: null,
          recurrence_mode: 'infinite_recurring',
          period: { value: 1, unit: 'month' },
          is_free_trial: false,
          payment_mode: null,
        },
      ],
    });

    expect(androidTrialPkg.subscriptionGroupId).toBeNull();
    expect(androidTrialPkg.subscriptionPeriod).toEqual(
      new AppActorSubscriptionPeriod(1, AppActorSubscriptionPeriodUnit.Month)
    );
    expect(androidTrialPkg.isEligibleForIntroOffer).toBe(true);
    expect(androidTrialPkg.hasFreeTrial).toBe(true);
    expect(androidTrialPkg.introductoryOffer?.id).toBe('trial7d');
    expect(androidTrialPkg.introductoryOffer?.paymentMode).toBe(
      AppActorOfferPaymentMode.FreeTrial
    );
    expect(androidTrialPkg.pricingPhases).toHaveLength(2);
    expect(androidTrialPkg.pricingPhases[0]).toEqual(
      new AppActorPricingPhase(
        'P7D',
        '$0.00',
        0,
        'USD',
        1,
        AppActorRecurrenceMode.FiniteRecurring,
        new AppActorSubscriptionPeriod(7, AppActorSubscriptionPeriodUnit.Day),
        true,
        AppActorOfferPaymentMode.FreeTrial
      )
    );
    expect(androidTrialPkg.pricingPhases[1]).toEqual(
      new AppActorPricingPhase(
        'P1M',
        '$9.99',
        9990000,
        'USD',
        null,
        AppActorRecurrenceMode.InfiniteRecurring,
        new AppActorSubscriptionPeriod(1, AppActorSubscriptionPeriodUnit.Month),
        false,
        null
      )
    );

    // Discounted recurring + single payment Android phases normalize paymentMode without free trial
    const androidDiscountPkg = AppActorPackage.fromJson({
      id: 'pkg_discount',
      package_type: 'monthly',
      product_id: 'com.appactor.pro.monthly',
      store: 'play_store',
      is_eligible_for_intro_offer: true,
      pricing_phases: [
        {
          billing_period: 'P1M',
          formatted_price: '$2.99',
          price_amount_micros: 2990000,
          currency_code: 'USD',
          billing_cycle_count: 3,
          recurrence_mode: 'finite_recurring',
          period: { value: 1, unit: 'month' },
          is_free_trial: false,
          payment_mode: 'discounted_recurring',
        },
        {
          billing_period: 'P1Y',
          formatted_price: '$19.99',
          price_amount_micros: 19990000,
          currency_code: 'USD',
          billing_cycle_count: 1,
          recurrence_mode: 'non_recurring',
          period: { value: 1, unit: 'year' },
          is_free_trial: false,
          payment_mode: 'single_payment',
        },
      ],
    });
    expect(androidDiscountPkg.hasFreeTrial).toBe(false);
    expect(androidDiscountPkg.pricingPhases[0]?.paymentMode).toBe(
      AppActorOfferPaymentMode.PayAsYouGo
    );
    expect(androidDiscountPkg.pricingPhases[1]?.paymentMode).toBe(
      AppActorOfferPaymentMode.PayUpFront
    );
    expect(androidDiscountPkg.pricingPhases[1]?.recurrenceMode).toBe(
      AppActorRecurrenceMode.NonRecurring
    );

    // Pricing phase with free trial alone makes hasFreeTrial true
    const phaseOnlyTrial = AppActorPackage.fromJson({
      id: 'pkg_phase_trial',
      package_type: 'monthly',
      product_id: 'com.appactor.pro.monthly',
      pricing_phases: [
        {
          billing_period: 'P3D',
          formatted_price: '$0.00',
          price_amount_micros: 0,
          is_free_trial: true,
          payment_mode: 'free_trial',
        },
      ],
    });
    expect(phaseOnlyTrial.hasFreeTrial).toBe(true);

    // Value equality across new models
    expect(
      new AppActorSubscriptionPeriod(
        1,
        AppActorSubscriptionPeriodUnit.Month
      ).equals(
        new AppActorSubscriptionPeriod(1, AppActorSubscriptionPeriodUnit.Month)
      )
    ).toBe(true);
    expect(
      androidTrialPkg.introductoryOffer?.equals(
        AppActorSubscriptionOffer.fromJson({
          id: 'trial7d',
          type: 'introductory',
          payment_mode: 'free_trial',
          price: 0,
          localized_price_string: '$0.00',
          period: { value: 7, unit: 'day' },
          period_count: 1,
        })
      )
    ).toBe(true);
    expect(
      androidTrialPkg.pricingPhases[0]?.equals(
        AppActorPricingPhase.fromJson({
          billing_period: 'P7D',
          formatted_price: '$0.00',
          price_amount_micros: 0,
          currency_code: 'USD',
          billing_cycle_count: 1,
          recurrence_mode: 'finite_recurring',
          period: { value: 7, unit: 'day' },
          is_free_trial: true,
          payment_mode: 'free_trial',
        })
      )
    ).toBe(true);

    // Malformed nested package offer fields throw
    expect(() =>
      AppActorPackage.fromJson({
        id: 'bad',
        product_id: 'com.app.bad',
        subscription_period: 'P1M',
      })
    ).toThrow('subscription_period must be an object.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'bad',
        product_id: 'com.app.bad',
        introductory_offer: 'free',
      })
    ).toThrow('introductory_offer must be an object.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'bad',
        product_id: 'com.app.bad',
        is_eligible_for_intro_offer: 'yes',
      })
    ).toThrow('is_eligible_for_intro_offer must be a boolean.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'bad',
        product_id: 'com.app.bad',
        promotional_offers: 'none',
      })
    ).toThrow('promotional_offers must be an array.');
    expect(() =>
      AppActorPackage.fromJson({
        id: 'bad',
        product_id: 'com.app.bad',
        pricing_phases: {},
      })
    ).toThrow('pricing_phases must be an array.');
  });

  it('parses experiment target, holdout, and exposure fields through getExperimentAssignment and getExperiment', async () => {
    const offeringAssignmentJson = {
      experiment_id: 'exp_1',
      experiment_key: 'paywall_v2',
      variant_id: 'var_b',
      variant_key: 'annual_first',
      payload: { headline: 'Save 50%' },
      value_type: 'json',
      assigned_at: '2026-12-08T12:00:00.000Z',
      target: {
        type: 'offering',
        offering_id: 'off_annual_first',
      },
      is_holdout: false,
      exposure_mode: 'manual',
      should_report_exposure: true,
    };
    const screenTarget = AppActorExperimentTarget.fromJson({
      type: 'screen',
      screen_revision_id: 'rev_42',
    });
    const remoteConfigTarget = AppActorExperimentTarget.fromJson({
      type: 'remote_config',
      remote_config_value_id: 'rc_val_7',
    });

    expect(screenTarget.isScreen).toBe(true);
    expect(screenTarget.screenRevisionId).toBe('rev_42');
    expect(screenTarget.offeringId).toBeNull();
    expect(screenTarget.remoteConfigValueId).toBeNull();
    expect(remoteConfigTarget.isRemoteConfig).toBe(true);
    expect(remoteConfigTarget.remoteConfigValueId).toBe('rc_val_7');
    expect(
      screenTarget.equals(
        new AppActorExperimentTarget('screen', null, 'rev_42', null)
      )
    ).toBe(true);

    mockExecute
      .mockResolvedValueOnce(success(offeringAssignmentJson))
      .mockResolvedValueOnce(success(null))
      .mockResolvedValueOnce(
        success({
          ...offeringAssignmentJson,
          experiment_key: 'holdout_exp',
          is_holdout: true,
          exposure_mode: 'auto',
          should_report_exposure: false,
        })
      )
      .mockResolvedValueOnce(success(null));

    // getExperimentAssignment hit
    const assignment =
      await AppActor.instance.getExperimentAssignment('paywall_v2');
    expect(assignment).not.toBeNull();
    expect(assignment?.target).toEqual(
      new AppActorExperimentTarget('offering', 'off_annual_first', null, null)
    );
    expect(assignment?.target?.isOffering).toBe(true);
    expect(assignment?.isHoldout).toBe(false);
    expect(assignment?.exposureMode).toBe('manual');
    expect(assignment?.shouldReportExposure).toBe(true);

    // getExperimentAssignment miss
    const missing =
      await AppActor.instance.getExperimentAssignment('missing_exp');
    expect(missing).toBeNull();

    // getExperiment hit
    const enrolledExp = await AppActor.instance.getExperiment('holdout_exp');
    expect(enrolledExp).toBeInstanceOf(AppActorExperiment);
    expect(enrolledExp.isEnrolled).toBe(true);
    expect(enrolledExp.variantKey).toBe('annual_first');
    expect(enrolledExp.target?.offeringId).toBe('off_annual_first');
    expect(enrolledExp.isHoldout).toBe(true);
    expect(enrolledExp.exposureMode).toBe('auto');
    expect(enrolledExp.shouldReportExposure).toBe(false);

    // getExperiment miss -> safe defaults
    const unenrolledExp =
      await AppActor.instance.getExperiment('unenrolled_exp');
    expect(unenrolledExp.isEnrolled).toBe(false);
    expect(unenrolledExp.variantKey).toBeNull();
    expect(unenrolledExp.target).toBeNull();
    expect(unenrolledExp.isHoldout).toBe(false);
    expect(unenrolledExp.exposureMode).toBeNull();
    expect(unenrolledExp.shouldReportExposure).toBe(false);

    expect(mockExecute.mock.calls).toEqual([
      [
        'get_experiment_assignment',
        JSON.stringify({ experiment_key: 'paywall_v2' }),
      ],
      [
        'get_experiment_assignment',
        JSON.stringify({ experiment_key: 'missing_exp' }),
      ],
      [
        'get_experiment_assignment',
        JSON.stringify({ experiment_key: 'holdout_exp' }),
      ],
      [
        'get_experiment_assignment',
        JSON.stringify({ experiment_key: 'unenrolled_exp' }),
      ],
    ]);

    expect(() =>
      AppActorExperimentAssignment.fromJson({
        experiment_id: 'exp_bad',
        experiment_key: 'bad',
        target: 'not_an_object',
      })
    ).toThrow('target must be an object.');
  });

  it('guards enum alias lookups and AppActorExperiment.get against prototype keys', () => {
    for (const protoKey of ['toString', 'constructor', 'valueOf']) {
      expect(appActorSubscriptionOfferTypeFromString(protoKey)).toBe(
        AppActorSubscriptionOfferType.Unknown
      );
      expect(appActorOfferPaymentModeFromString(protoKey)).toBe(
        AppActorOfferPaymentMode.Unknown
      );
      expect(appActorRecurrenceModeFromString(protoKey)).toBe(
        AppActorRecurrenceMode.Unknown
      );
      expect(appActorSubscriptionPeriodUnitFromString(protoKey)).toBe(
        AppActorSubscriptionPeriodUnit.Unknown
      );
      expect(appActorSubscriptionStatusFromString(protoKey)).toBe(
        AppActorSubscriptionStatus.Unknown
      );
    }

    const experiment = new AppActorExperiment(
      'proto_test',
      AppActorExperimentAssignment.fromJson({
        experiment_id: 'exp_proto',
        experiment_key: 'proto_test',
        variant_id: 'var_1',
        variant_key: 'A',
        payload: { title: 'Hello' },
        value_type: 'json',
        assigned_at: '2026-12-08T12:00:00.000Z',
      })
    );

    expect(experiment.get('title')).toBe('Hello');
    expect(experiment.get('toString')).toBeUndefined();
    expect(experiment.get('constructor')).toBeUndefined();
    expect(experiment.get('valueOf')).toBeUndefined();
  });
});

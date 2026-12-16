import {
  AppActorCancellationReason,
  AppActorOwnershipType,
  AppActorPeriodType,
  type AppActorProductType,
  AppActorPurchaseStatus,
  AppActorStore,
  AppActorSubscriptionStatus,
  AppActorVerificationResult,
  appActorModelEquals,
  mapListValues,
  mapStringLists,
  mapValues,
  optionalBoolean,
  optionalInteger,
  optionalString,
  optionalStringArray,
  parseCancellationReason,
  parseOwnershipType,
  parsePeriodType,
  parseProductType,
  parsePurchaseStatus,
  parseStore,
  parseSubscriptionStatus,
  parseVerificationResult,
  requireInteger,
  requireRecord,
  requireString,
  type JsonMap,
  type JsonObject,
} from './types';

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

function optionalProductType(value: unknown): AppActorProductType | undefined {
  return value == null
    ? undefined
    : parseProductType(requireString(value, 'product_type'));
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
    public readonly activePromotionalOfferId?: string,
    public readonly productType?: AppActorProductType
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
      ),
      optionalProductType(json.product_type)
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
    public readonly activePromotionalOfferId?: string,
    public readonly productType?: AppActorProductType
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
      ),
      optionalProductType(json.product_type)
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
    public readonly isRefund?: boolean,
    public readonly productType?: AppActorProductType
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
      optionalBoolean(json.is_refund, 'is_refund'),
      optionalProductType(json.product_type)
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

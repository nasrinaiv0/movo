'use strict';
const { appleAppId } = require('./appleAppId');
const { appleIapKey } = require('./appleIapKey');

const crypto = require('crypto');
const products = require('../_lib/store-products');
const { approvedEdition } = require('./platinum');

const BUNDLE_ID = 'com.nasrinai.movo';
const PRODUCT_TIERS = Object.freeze({ pro: 1, pro_plus: 2 });

function appAccountTokenForUser(userId) {
  const hex = crypto.createHash('sha256').update('movo-store-account:' + userId).digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return value.slice(0, 8) + '-' + value.slice(8, 12) + '-' + value.slice(12, 16) + '-' + value.slice(16, 20) + '-' + value.slice(20);
}

// Original IDs still identify valid older Apple transactions. Never accept an
// Apple-only identifier in a Play verification or notification.
function getProduct(productId, platform = 'google') {
  if (typeof productId !== 'string' || !productId) return null;
  if (Object.hasOwn(products, productId)) return products[productId];
  if (platform === 'apple') return Object.values(products).find(p => p.appleProductId === productId) || null;
  return null;
}

function safeDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function appleVerifierConfig() {
  const root = Buffer.from(require('./certs/apple-root-g3.json').der, 'base64');
  if (crypto.createHash('sha256').update(root).digest('hex') !== '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179') throw new Error('apple_root_invalid');
  const rootCerts = [root];
  const appAppleId = appleAppId(process.env.APPLE_APP_ID);
  if (!appAppleId) throw new Error('apple_verification_not_configured');
  const { Environment, SignedDataVerifier } = require('@apple/app-store-server-library');
  return { rootCerts, appAppleId, Environment, SignedDataVerifier };
}

async function decodeAppleTransaction(jws) {
  if (!jws || typeof jws !== 'string' || jws.length > 20000) throw new Error('invalid_apple_transaction');
  const config = appleVerifierConfig();
  for (const candidate of [config.Environment.PRODUCTION, config.Environment.SANDBOX]) {
    if (candidate === config.Environment.PRODUCTION && (!Number.isFinite(config.appAppleId) || config.appAppleId <= 0)) continue;
    try {
      const verifier = new config.SignedDataVerifier(
        config.rootCerts,
        true,
        candidate,
        BUNDLE_ID,
        candidate === config.Environment.PRODUCTION ? config.appAppleId : undefined,
      );
      const transaction = await verifier.verifyAndDecodeTransaction(jws);
      if (transaction.bundleId !== BUNDLE_ID) throw new Error('apple_bundle_mismatch');
      return { transaction, environment: candidate === config.Environment.SANDBOX ? 'sandbox' : 'production' };
    } catch (error) {
      if (error?.message === 'apple_bundle_mismatch') throw error;
    }
  }
  throw new Error('apple_transaction_verification_failed');
}

async function verifyAppleNotification(signedPayload) {
  if (!signedPayload || typeof signedPayload !== 'string' || signedPayload.length > 100000) throw new Error('invalid_apple_notification');
  const config = appleVerifierConfig();
  for (const candidate of [config.Environment.PRODUCTION, config.Environment.SANDBOX]) {
    if (candidate === config.Environment.PRODUCTION && (!Number.isFinite(config.appAppleId) || config.appAppleId <= 0)) continue;
    try {
      const verifier = new config.SignedDataVerifier(
        config.rootCerts,
        true,
        candidate,
        BUNDLE_ID,
        candidate === config.Environment.PRODUCTION ? config.appAppleId : undefined,
      );
      const notification = await verifier.verifyAndDecodeNotification(signedPayload);
      if (notification.data && notification.data.bundleId !== BUNDLE_ID) throw new Error('apple_bundle_mismatch');
      if (notification.data?.signedRenewalInfo) {
        const renewal = await verifier.verifyAndDecodeRenewalInfo(notification.data.signedRenewalInfo);
        const tx = await verifier.verifyAndDecodeTransaction(notification.data.signedTransactionInfo);
        if (renewal.originalTransactionId !== tx.originalTransactionId) throw new Error('apple_renewal_mismatch');
      }
      return notification;
    } catch (error) {
      if (error?.message === 'apple_bundle_mismatch') throw error;
    }
  }
  throw new Error('apple_notification_verification_failed');
}

// Retry only an idempotent lookup, never the purchase or entitlement write.
// Apple marks retryable API errors separately from permanent 4xx responses.
async function currentAppleTransaction(client, transactionId) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await client.getTransactionInfo(transactionId);
    } catch (error) {
      const status = error?.httpStatusCode;
      const transient = [4040002, 4040004, 4040006, 5000001].includes(error?.apiError)
        || [502, 503, 504].includes(status)
        || (!status && ['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(error?.code));
      if (transient && attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 500));
        continue;
      }
      if (status === 401 || status === 403) throw new Error('apple_api_auth');
      if (status === 404) throw new Error('apple_api_not_found');
      if (status === 429) throw new Error('apple_api_rate_limited');
      throw new Error('apple_api_unavailable');
    }
  }
}

async function verifyApple(jws, userId) {
  const submitted = await decodeAppleTransaction(jws);
  const { AppStoreServerAPIClient, Environment } = require('@apple/app-store-server-library');
  const signingKey = appleIapKey(process.env.APPLE_IAP_SIGNING_KEY);
  const keyId = process.env.APPLE_IAP_KEY_ID?.trim();
  const issuerId = process.env.APPLE_IAP_ISSUER_ID?.trim();
  if (!keyId || !issuerId) throw new Error('apple_server_api_not_configured');
  if (!signingKey) throw new Error('apple_signing_key_invalid');
  const client = new AppStoreServerAPIClient(signingKey, keyId, issuerId, BUNDLE_ID,
    submitted.environment === 'sandbox' ? Environment.SANDBOX : Environment.PRODUCTION);
  const current = await currentAppleTransaction(client, String(submitted.transaction.transactionId));
  const { transaction, environment } = await decodeAppleTransaction(current.signedTransactionInfo);
  if (transaction.transactionId !== submitted.transaction.transactionId || environment !== submitted.environment) throw new Error('invalid_apple_transaction');
  return appleEntitlement(transaction, environment, userId);
}

function appleEntitlement(transaction, environment, userId) {
  if (transaction.type !== 'Auto-Renewable Subscription') throw new Error('unsupported_apple_product_type');
  const product = getProduct(transaction.productId, 'apple');
  if (!product) throw new Error('unknown_store_product');
  const expectedAccount = appAccountTokenForUser(userId);
  if (typeof transaction.appAccountToken !== 'string' || transaction.appAccountToken.toLowerCase() !== expectedAccount.toLowerCase()) {
    throw new Error('purchase_account_mismatch');
  }
  const expiresAt = safeDate(transaction.expiresDate);
  if (!transaction.transactionId || !transaction.originalTransactionId || !expiresAt) throw new Error('incomplete_apple_transaction');
  const status = transaction.revocationDate ? 'revoked' : (expiresAt.getTime() > Date.now() ? 'active' : 'expired');
  return {
    eventAt: new Date(transaction.signedDate).toISOString(),
    purchasedAt: new Date(transaction.purchaseDate).toISOString(),
    paidVerified: environment === 'production' && transaction.offerDiscountType !== 'FREE_TRIAL' && Number(transaction.price) > 0,
    platform: 'apple',
    productId: transaction.productId,
    tier: product.tier,
    storeSubscriptionKey: String(transaction.originalTransactionId),
    storeTransactionId: String(transaction.transactionId),
    originalTransactionId: String(transaction.originalTransactionId),
    purchaseTokenHash: null,
    status,
    expiresAt: expiresAt.toISOString(),
    environment,
  };
}

async function verifyGoogle(purchaseToken, productId, userId, { skipPaymentCheck = false } = {}) {
  if (!purchaseToken || typeof purchaseToken !== 'string' || purchaseToken.length > 4096) throw new Error('invalid_google_purchase_token');
  if (productId && !getProduct(productId)) throw new Error('unknown_store_product');
  const packageName = BUNDLE_ID;
  const serviceAccountRaw = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountRaw) throw new Error('google_play_verification_not_configured');
  let credentials;
  try { credentials = JSON.parse(serviceAccountRaw); } catch { throw new Error('google_play_credentials_invalid'); }
  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
  const publisher = google.androidpublisher({ version: 'v3', auth });
  const response = await publisher.purchases.subscriptionsv2.get({ packageName, token: purchaseToken }, { timeout: 15000 });
  const data = response?.data || {};
  // Google, not the mobile client, classifies trusted license-test tokens.
  const isLicenseTest = Boolean(data.testPurchase);
  const lineItem = (data.lineItems || []).filter(item => productId ? item.productId === productId : !!getProduct(item.productId))
    .sort((a,b) => Date.parse(b.expiryTime)-Date.parse(a.expiryTime))[0];
  if (!lineItem) throw new Error('google_product_mismatch');
  productId = lineItem.productId;
  const product = getProduct(productId);
  if (approvedEdition(productId) && lineItem.offerDetails?.basePlanId !== product.basePlanId) {
    throw new Error('google_product_mismatch');
  }
  const expectedAccount = appAccountTokenForUser(userId);
  const linkedAccount = data.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (typeof linkedAccount !== 'string' || linkedAccount.toLowerCase() !== expectedAccount.toLowerCase()) throw new Error('purchase_account_mismatch');
  const expiresAt = safeDate(lineItem.expiryTime);
  if (!expiresAt) throw new Error('incomplete_google_subscription');
  const state = String(data.subscriptionState || '');
  const statusMap = {
    SUBSCRIPTION_STATE_ACTIVE: 'active',
    SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'grace_period',
    // A normal cancellation ends renewal, not an already-paid verified term.
    SUBSCRIPTION_STATE_CANCELED: expiresAt.getTime() > Date.now() ? 'active' : 'expired',
    SUBSCRIPTION_STATE_PAUSED: 'paused',
    SUBSCRIPTION_STATE_ON_HOLD: 'on_hold',
    SUBSCRIPTION_STATE_EXPIRED: 'expired',
    SUBSCRIPTION_STATE_PENDING: 'pending',
    SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED: 'expired',
  };
  const status = statusMap[state] || 'pending';
  const purchaseTokenHash = crypto.createHash('sha256').update(purchaseToken).digest('hex');
  const orderId = lineItem.latestSuccessfulOrderId || data.latestOrderId;
  let paidVerified = false;
  if (!isLicenseTest && !skipPaymentCheck && ['active', 'grace_period'].includes(status) && !lineItem.offerPhase?.freeTrial && orderId && publisher.orders?.get) {
    // Subscription access is verified above. Order details are separate evidence for paid rewards.
    let order;
    try {
      order = (await publisher.orders.get({ packageName, orderId }, { timeout: 5000 }))?.data;
    } catch {
      console.warn('[movo-purchases] Google Play paid order evidence unavailable');
    }
    const purchasedLine = order?.lineItems?.find(item => item.productId === productId);
    paidVerified = order ? order.state === 'PROCESSED' && !!purchasedLine && (Number(purchasedLine.total?.units || 0) > 0 || Number(purchasedLine.total?.nanos || 0) > 0) : null;
  }
  return {
    replaceLinked: ['SUBSCRIPTION_STATE_ACTIVE','SUBSCRIPTION_STATE_IN_GRACE_PERIOD','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_CANCELED','SUBSCRIPTION_STATE_EXPIRED'].includes(state),
    linkedPurchaseTokenHash: data.linkedPurchaseToken ? crypto.createHash('sha256').update(data.linkedPurchaseToken).digest('hex') : null,
    eventAt: new Date().toISOString(),
    purchasedAt: null,
    paidVerified,
    platform: 'google',
    productId,
    tier: product.tier,
    storeSubscriptionKey: purchaseTokenHash,
    storeTransactionId: String(orderId || purchaseTokenHash),
    originalTransactionId: null,
    purchaseTokenHash,
    status,
    expiresAt: expiresAt.toISOString(),
    environment: isLicenseTest ? 'sandbox' : 'production',
    needsAcknowledgement: data.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
    purchaseToken,
  };
}

module.exports = {
  appAccountTokenForUser,
  getProduct,
  decodeAppleTransaction,
  verifyAppleNotification,
  verifyApple,
  appleEntitlement,
  verifyGoogle,
  PRODUCT_TIERS,
};

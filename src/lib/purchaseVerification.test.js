const signingKey = require('crypto').generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' });
describe('MOVO store purchase verification', () => {
  const userId = '123e4567-e89b-42d3-a456-426614174000';
  let verifyApple;
  let verifierIds;
  let verifyGoogle;
  let appAccountTokenForUser;
  let applePayload;
  let googleOrder;
  let googleOverrides;
  let verifiedEnvironments;
  let orderLookupFailure;
  let appleEnvironment, appleServerEnvironment, appleSignatureValid, serverEnvironments;

  beforeEach(() => {
    jest.resetModules();
    verifierIds = [];
    googleOverrides={}; verifiedEnvironments=[]; orderLookupFailure=false;
    appleEnvironment='Production'; appleServerEnvironment=null; appleSignatureValid=true; serverEnvironments=[];
    process.env.APPLE_ROOT_CERTS_BASE64 = 'Y2VydA==';
    process.env.APPLE_APP_ID = '123456789';
    process.env.APPLE_IAP_SIGNING_KEY=signingKey; process.env.APPLE_IAP_KEY_ID='test-id'; process.env.APPLE_IAP_ISSUER_ID='test-issuer';
    process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = JSON.stringify({ client_email: 'test@example.iam.gserviceaccount.com', private_key: 'test-key' });
    googleOrder = { state:'PROCESSED', lineItems:[{productId:'com.nasrinai.movo.proplus.monthly', total:{units:'1'}}] };
    applePayload = {
      bundleId: 'com.nasrinai.movo',
      productId: 'com.nasrinai.movo.pro.monthly',
      transactionId: '200000000000001',
      originalTransactionId: '200000000000000',
      appAccountToken: null,
      expiresDate: Date.now() + 86400000,
      signedDate: Date.now(),
      purchaseDate: Date.now()-1000,
      revocationDate: null,
      type: 'Auto-Renewable Subscription',
    };
    jest.doMock('@apple/app-store-server-library', () => ({
      Environment: { PRODUCTION: 'Production', SANDBOX: 'Sandbox' },
      AppStoreServerAPIClient: class { constructor(_key,_id,_issuer,_bundle,environment){serverEnvironments.push(environment);} async getTransactionInfo() { return { signedTransactionInfo: 'current-server-jws' }; } },
      SignedDataVerifier: class {
        constructor(roots, online, environment, bundle, appId) {
          this.environment = environment;
          verifiedEnvironments.push(environment);
          verifierIds.push(appId);
        }
        async verifyAndDecodeTransaction(jws) {
          const expected=jws==='current-server-jws' ? appleServerEnvironment || appleEnvironment : appleEnvironment;
          if(!appleSignatureValid || this.environment!==expected)throw Error('invalid signed environment');
          return applePayload;
        }
        async verifyAndDecodeNotification(){
          if(!appleSignatureValid || this.environment!==appleEnvironment)throw Error('invalid signed environment');
          return {notificationUUID:'test-event',notificationType:'TEST',data:{bundleId:applePayload.bundleId,environment:appleEnvironment}};
        }
      },
    }));
    jest.doMock('googleapis', () => ({
      google: {
        auth: { GoogleAuth: class {} },
        androidpublisher: () => ({
          orders: { get: async () => { if(orderLookupFailure) throw new Error('provider_order_unavailable'); return {data:googleOrder}; } },
          purchases: {
            subscriptionsv2: {
              get: async () => ({ data: {
                subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
                latestOrderId: 'GPA.1234-5678-9012-34567',
                acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
                externalAccountIdentifiers: { obfuscatedExternalAccountId: appAccountTokenForUser(userId) },
                lineItems: [{ productId: 'com.nasrinai.movo.proplus.monthly', expiryTime: new Date(Date.now() + 86400000).toISOString() }],
                ...googleOverrides,
              } }),
            },
          },
        }),
      },
    }));
    ({ verifyApple, verifyGoogle, appAccountTokenForUser } = require('../../api/lib/purchaseVerification'));
    applePayload.appAccountToken = appAccountTokenForUser(userId);
  });

  afterEach(() => {
    delete process.env.APPLE_ROOT_CERTS_BASE64;
    delete process.env.APPLE_APP_ID;
    delete process.env.APPLE_IAP_SIGNING_KEY; delete process.env.APPLE_IAP_KEY_ID; delete process.env.APPLE_IAP_ISSUER_ID;
    delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    jest.dontMock('@apple/app-store-server-library');
    jest.dontMock('googleapis');
  });

  test('the production verifier receives the exact numeric App Store ID from a formatted setting', async () => {
    process.env.APPLE_APP_ID = ' "id6754321098" ';
    await verifyApple('signed-jws', userId);
    expect(verifierIds).toEqual([6754321098, 6754321098]);
  });

  test('a numeric expression cannot select an Apple app for verification', async () => {
    process.env.APPLE_APP_ID = '1e9';
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('apple_verification_not_configured');
    expect(verifierIds).toEqual([]);
  });

  test('creates a stable non-PII UUID account token', () => {
    const token = appAccountTokenForUser(userId);
    expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    expect(appAccountTokenForUser(userId)).toBe(token);
    expect(token).not.toContain(userId);
  });

  test('verifies Apple signed subscription and maps product to the server-owned tier', async () => {
    const result = await verifyApple('signed-jws', userId);
    expect(result).toMatchObject({
      platform: 'apple',
      productId: 'com.nasrinai.movo.pro.monthly',
      tier: 'pro',
      status: 'active',
      originalTransactionId: '200000000000000',
      environment: 'production',
    });
  });

  test('Apple Gold v2 preserves the product ID for renewals and revocations and is unavailable on Play', async () => {
    const productId = 'com.nasrinai.movo.pro.monthly.v2';
    applePayload.productId = productId;
    await expect(verifyApple('signed-jws', userId)).resolves.toMatchObject({ productId, tier: 'pro', status: 'active' });
    applePayload.revocationDate = Date.now();
    await expect(verifyApple('signed-jws', userId)).resolves.toMatchObject({ productId, status: 'revoked' });
    await expect(verifyGoogle('play-token', productId, userId)).rejects.toThrow('unknown_store_product');
    applePayload.productId += '.unknown';
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('unknown_store_product');
  });

  test('rejects an unbound Apple transaction', async () => {
    applePayload.appAccountToken = null;
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('purchase_account_mismatch');
  });

  test('rejects Apple transactions bound to another MOVO account', async () => {
    applePayload.appAccountToken = appAccountTokenForUser('another-user');
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('purchase_account_mismatch');
  });

  test('rejects non-subscription Apple products and mismatched bundle identifiers', async () => {
    applePayload.type = 'Non-Consumable';
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('unsupported_apple_product_type');
    applePayload.type = 'Auto-Renewable Subscription';
    applePayload.bundleId = 'com.example.other';
    await expect(verifyApple('signed-jws', userId)).rejects.toThrow('apple_bundle_mismatch');
  });

  test('verifies Google subscription token and hashes the token before persistence', async () => {
    const result = await verifyGoogle('private-google-token', 'com.nasrinai.movo.proplus.monthly', userId);
    expect(result).toMatchObject({
      platform: 'google',
      productId: 'com.nasrinai.movo.proplus.monthly',
      tier: 'pro_plus',
      status: 'active',
      needsAcknowledgement: true,
      environment: 'production',
    });
    expect(result.purchaseTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.purchaseTokenHash).not.toBe('private-google-token');
  });

  test('Apple free trials never qualify for paid referrals', async () => {
    applePayload.appAccountToken = appAccountTokenForUser(userId);
    applePayload.price = 1000; applePayload.offerDiscountType = 'FREE_TRIAL';
    expect((await verifyApple('signed',userId)).paidVerified).toBe(false);
    applePayload.offerDiscountType = undefined;
    expect((await verifyApple('signed',userId)).paidVerified).toBe(true);
  });
  test('Google zero-price, refunded and unrelated order items never qualify', async () => {
    const verify = () => verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId);
    expect((await verify()).paidVerified).toBe(true);
    googleOrder.lineItems[0].total.units='0';
    expect((await verify()).paidVerified).toBe(false);
    googleOrder.lineItems[0].total.units='1'; googleOrder.state='REFUNDED';
    expect((await verify()).paidVerified).toBe(false);
    googleOrder.state='PROCESSED'; googleOrder.lineItems[0].productId='unrelated';
    expect((await verify()).paidVerified).toBe(false);
  });

  test('keeps verified Google Play access when the separate Orders API is unavailable', async () => {
    orderLookupFailure = true;
    await expect(verifyGoogle('token', 'com.nasrinai.movo.proplus.monthly', userId)).resolves.toMatchObject({
      status: 'active', environment: 'production', paidVerified: null, needsAcknowledgement: true,
    });
    googleOverrides.externalAccountIdentifiers = { obfuscatedExternalAccountId: 'another-owner' };
    await expect(verifyGoogle('token', 'com.nasrinai.movo.proplus.monthly', userId)).rejects.toThrow('purchase_account_mismatch');
  });

  test('uses the selected Google line item’s successful order and excludes a free-trial phase', async () => {
    const verify = () => verifyGoogle('token', 'com.nasrinai.movo.proplus.monthly', userId);
    googleOverrides.latestOrderId = undefined;
    const item = { productId: 'com.nasrinai.movo.proplus.monthly', expiryTime: new Date(Date.now() + 86400000).toISOString(), latestSuccessfulOrderId: 'GPA.line-order' };
    googleOverrides.lineItems = [item];
    expect(await verify()).toMatchObject({ storeTransactionId: item.latestSuccessfulOrderId, paidVerified: true });
    item.offerPhase = { freeTrial: {} };
    orderLookupFailure = true;
    expect(await verify()).toMatchObject({ status: 'active', paidVerified: false });
  });

  test('rejects unknown store products', async () => {
    await expect(verifyGoogle('private-google-token', 'com.unknown.product', userId)).rejects.toThrow('unknown_store_product');
  });
  test('never falls back to the Apple Sandbox verifier', async()=>{
    await verifyApple('signed',userId);
    expect(verifiedEnvironments.every(e=>e==='Production')).toBe(true);
    expect(serverEnvironments).toEqual(['Production']);
  });
  test('verified Apple Sandbox purchases use the Sandbox server and never earn paid rewards', async()=>{
    appleEnvironment='Sandbox'; applePayload.price=1000;
    expect(await verifyApple('sandbox-jws',userId)).toMatchObject({environment:'sandbox',status:'active',paidVerified:false});
    expect(serverEnvironments).toEqual(['Sandbox']);
    expect(verifiedEnvironments).toContain('Sandbox');
  });
  test('Sandbox verification still rejects forged, foreign-account and mixed-environment receipts', async()=>{
    appleEnvironment='Sandbox'; appleSignatureValid=false;
    await expect(verifyApple('forged',userId)).rejects.toThrow('apple_transaction_verification_failed');
    appleSignatureValid=true; applePayload.appAccountToken=appAccountTokenForUser('other');
    await expect(verifyApple('sandbox',userId)).rejects.toThrow('purchase_account_mismatch');
    applePayload.appAccountToken=appAccountTokenForUser(userId); appleServerEnvironment='Production';
    await expect(verifyApple('sandbox',userId)).rejects.toThrow('invalid_apple_transaction');
  });
  test('Sandbox subscriptions expire and revoke using Apple evidence', async()=>{
    appleEnvironment='Sandbox'; applePayload.expiresDate=Date.now()-1000;
    expect(await verifyApple('sandbox',userId)).toMatchObject({environment:'sandbox',status:'expired',paidVerified:false});
    applePayload.expiresDate=Date.now()+86400000;applePayload.revocationDate=Date.now();
    expect((await verifyApple('sandbox',userId)).status).toBe('revoked');
  });
  test('signed Sandbox notifications are accepted while forged notifications fail', async()=>{
    appleEnvironment='Sandbox';
    const {verifyAppleNotification}=require('../../api/lib/purchaseVerification');
    expect((await verifyAppleNotification('signed')).data.environment).toBe('Sandbox');
    appleSignatureValid=false;
    await expect(verifyAppleNotification('forged')).rejects.toThrow('apple_notification_verification_failed');
  });
  test.each(['SUBSCRIPTION_STATE_PENDING','SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_ON_HOLD','SUBSCRIPTION_STATE_EXPIRED'])('does not grant access for %s',async state=>{
    googleOverrides.subscriptionState=state;
    const result=await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId);
    expect(['active','grace_period']).not.toContain(result.status);
  });
  test('Google canceled subscriptions remain active before server expiry and expire after it',async()=>{
    googleOverrides.subscriptionState='SUBSCRIPTION_STATE_CANCELED';
    googleOverrides.lineItems=[{productId:'com.nasrinai.movo.proplus.monthly',expiryTime:new Date(Date.now()+86400000).toISOString()}];
    expect((await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId)).status).toBe('active');
    googleOverrides.lineItems=[{productId:'com.nasrinai.movo.proplus.monthly',expiryTime:new Date(Date.now()-86400000).toISOString()}];
    expect((await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId)).status).toBe('expired');
  });
  test('Google license-test cancellation never qualifies as paid referral',async()=>{
    googleOverrides.testPurchase={};googleOverrides.subscriptionState='SUBSCRIPTION_STATE_CANCELED';
    googleOverrides.lineItems=[{productId:'com.nasrinai.movo.proplus.monthly',expiryTime:new Date(Date.now()+86400000).toISOString()}];
    expect(await verifyGoogle('test-token','com.nasrinai.movo.proplus.monthly',userId)).toMatchObject({environment:'sandbox',status:'active',paidVerified:false});
    googleOverrides.lineItems=[{productId:'com.nasrinai.movo.proplus.monthly',expiryTime:new Date(Date.now()-86400000).toISOString()}];
    expect((await verifyGoogle('test-token','com.nasrinai.movo.proplus.monthly',userId)).status).toBe('expired');
  });
  test('explicitly revoked and expired Google subscriptions never resume access from a future expiry', async () => {
    googleOverrides.lineItems = [{productId:'com.nasrinai.movo.proplus.monthly', expiryTime: new Date(Date.now() + 86400000).toISOString()}];
    for (const state of ['SUBSCRIPTION_STATE_EXPIRED','SUBSCRIPTION_STATE_PAUSED','SUBSCRIPTION_STATE_ON_HOLD']) {
      googleOverrides.subscriptionState = state;
      expect((await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId)).status).not.toBe('active');
    }
  });
  test('verifies license-test tokens as sandbox with no paid referral or cross-account bypass',async()=>{
    googleOverrides.testPurchase={};
    orderLookupFailure=true;
    const verified=await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId);
    expect(verified).toMatchObject({environment:'sandbox',status:'active',paidVerified:false,needsAcknowledgement:true});
    expect(verified.purchaseTokenHash).toMatch(/^[a-f0-9]{64}$/);
    googleOverrides={externalAccountIdentifiers:{obfuscatedExternalAccountId:appAccountTokenForUser('attacker')}};
    await expect(verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId)).rejects.toThrow('purchase_account_mismatch');
  });
  test('passes only a hash of the verified predecessor to the atomic commit',async()=>{
    googleOverrides.linkedPurchaseToken='old-secret-token';
    const result=await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId);
    expect(result.linkedPurchaseTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.linkedPurchaseTokenHash).not.toContain('old-secret');
  });

  test('refund processing is independent of optional order-payment evidence',async()=>{
    orderLookupFailure=true;
    const verified=await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId,{skipPaymentCheck:true});
    expect(verified.paidVerified).toBe(false);
    googleOverrides.subscriptionState='SUBSCRIPTION_STATE_EXPIRED';
    expect((await verifyGoogle('token','com.nasrinai.movo.proplus.monthly',userId)).status).toBe('expired');
  });
  test('missing Apple app identity is a configuration failure, not a bad receipt',async()=>{
    delete process.env.APPLE_APP_ID;
    await expect(verifyApple('signed',userId)).rejects.toThrow('apple_verification_not_configured');
  });

});

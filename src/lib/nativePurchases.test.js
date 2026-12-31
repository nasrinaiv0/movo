global.TextEncoder = require('util').TextEncoder;

jest.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: jest.fn() } }));
jest.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { SUBS: 'subs' },
  NativePurchases: {
    configure: jest.fn().mockResolvedValue(undefined),
    isBillingSupported: jest.fn().mockResolvedValue({ isBillingSupported: true }),
    getProducts: jest.fn().mockResolvedValue({ products: [] }),
    purchaseProduct: jest.fn(),
    restorePurchases: jest.fn().mockResolvedValue(undefined),
    getPurchases: jest.fn(),
    getUnfinishedTransactions: jest.fn().mockResolvedValue({ transactions: [] }),
    finishTransaction: jest.fn().mockResolvedValue(undefined),
    acknowledgePurchase: jest.fn().mockResolvedValue(undefined),
    manageSubscriptions: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock('./supabaseClient', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('./platform', () => ({ apiUrl: (value) => value, isNativeApp: () => true }));

describe('native store purchase lifecycle', () => {
  let NativePurchases;
  let Capacitor;
  let restoreStorePurchases;
  let getStoreProducts;
  let purchaseStoreProduct;
  let syncStorePurchases;
  const session = { access_token: 'session-token', user: { id: '123e4567-e89b-42d3-a456-426614174000' } };

  beforeEach(() => {
    jest.resetModules();
    global.fetch = jest.fn();
    ({ NativePurchases } = require('@capgo/native-purchases'));
    ({ Capacitor } = require('@capacitor/core'));
    require('./supabaseClient').supabase.auth.getSession.mockResolvedValue({ data: { session } });
    ({ restoreStorePurchases, purchaseStoreProduct, getStoreProducts, syncStorePurchases } = require('./nativePurchases'));
  });

  afterEach(() => jest.restoreAllMocks());

  const gold = 'com.nasrinai.movo.pro.monthly';
  const appleGold = gold + '.v2';
  const goldCases = [
    ['ios', appleGold, 'monthly'],
    ['android', gold, 'monthly'],
    ['ios', 'com.nasrinai.movo.pro.annual', 'gold-annual'],
    ['android', 'com.nasrinai.movo.pro.annual', 'gold-annual'],
  ];

  function goldTrial(platform, id, basePlan) {
    return {
      ...(platform === 'ios' ? { identifier: id, introEligibility: 2 }
        : { identifier: basePlan, planIdentifier: id, offerId: 'trial', offerToken: 'eligible' }),
      price: 950, priceString: '₱950', currencyCode: 'PHP', subscriptionPeriod: { unit: basePlan === 'monthly' ? 2 : 3, numberOfUnits: 1 },
      introductoryPrice: { type: 0, paymentMode: 0, price: 0, identifier: 'trial', numberOfPeriods: 1,
        subscriptionPeriod: { unit: 2, numberOfUnits: 1 } },
    };
  }

  test.each(goldCases)('%s %s trial uses a live subscription, verifies it and never caches eligibility', async (platform, id, basePlan) => {
    Capacitor.getPlatform.mockReturnValue(platform);
    Object.defineProperty(window, 'crypto', { configurable: true,
      value: { subtle: { digest: async () => new Uint8Array(32).buffer } } });
    NativePurchases.getProducts.mockResolvedValue({ products: [goldTrial(platform, id, basePlan)] });
    const [offer] = await getStoreProducts();
    expect(offer).toMatchObject({ productIdentifier: id, freeMonth: true });
    expect(localStorage.getItem('movo.store-prices.v1')).toBeNull();
    NativePurchases.purchaseProduct.mockResolvedValue({ productIdentifier: offer.productIdentifier,
      purchaseToken: 'play-token', jwsRepresentation: 'signed-ios', transactionId: '123', needsFinish: true });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, acknowledged: true }) });
    await purchaseStoreProduct(offer, session);
    expect(NativePurchases.getProducts).toHaveBeenCalledTimes(2);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledTimes(1);
    const args = NativePurchases.purchaseProduct.mock.calls[0][0];
    expect(args).toMatchObject({ productIdentifier: offer.productIdentifier, productType: 'subs', autoAcknowledgePurchases: false });
    expect(args.appAccountToken).toBeTruthy();
    expect(global.fetch.mock.calls[1][0]).toBe('/api/purchases/verify');
    if (platform === 'android') expect(args).toMatchObject({ planIdentifier: basePlan, offerToken: 'eligible' });
    else {
      expect(args).not.toHaveProperty('offerToken');
      expect(NativePurchases.finishTransaction).toHaveBeenCalledWith({ transactionId: '123' });
    }
  });

  test.each(goldCases)('%s %s lost trial eligibility stops before paid checkout', async (platform, id, basePlan) => {
    Capacitor.getPlatform.mockReturnValue(platform);
    const product = goldTrial(platform, id, basePlan);
    NativePurchases.getProducts.mockResolvedValueOnce({ products: [product] })
      .mockResolvedValueOnce({ products: [{ ...product, introEligibility: 1, offerId: null, offerToken: 'paid', introductoryPrice: null }] });
    const [offer] = await getStoreProducts();
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) });
    await expect(purchaseStoreProduct(offer, session)).rejects.toMatchObject({ code: 'store_offer_changed' });
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test.each(goldCases)('%s %s never trusts a free-month flag without a store offer', async (platform, id, basePlan) => {
    Capacitor.getPlatform.mockReturnValue(platform);
    const regular = { ...goldTrial(platform, id, basePlan), freeMonth: true,
      introductoryPrice: null, offerId: null, offerToken: 'regular', introEligibility: 0 };
    NativePurchases.getProducts.mockResolvedValue({ products: [regular] });
    const [offer] = await getStoreProducts();
    expect(offer.freeMonth).toBe(false);
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) });
    await expect(purchaseStoreProduct({ ...offer, freeMonth: true }, session)).rejects.toMatchObject({ code: 'store_offer_changed' });
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test.each(['ios','android'])('%s requests and buys only its own Gold Monthly ID', async platform => {
    Capacitor.getPlatform.mockReturnValue(platform);
    Object.defineProperty(window, 'crypto', { configurable: true,
      value: { subtle: { digest: async () => new Uint8Array(32).buffer } } });
    const ios = platform === 'ios';
    const id = ios ? appleGold : gold;
    const wrong = ios ? gold : appleGold;
    NativePurchases.getProducts.mockResolvedValue({ products: [wrong, id].map(productIdentifier => ({
      ...(ios ? { identifier: productIdentifier } : { identifier: 'monthly', planIdentifier: productIdentifier, offerToken: 'offer' }),
      priceString: productIdentifier === id ? 'live quote' : 'wrong store',
    })) });
    const offers = await getStoreProducts();
    const ids = NativePurchases.getProducts.mock.calls[0][0].productIdentifiers;
    expect(ids).toHaveLength(4);
    expect(ids).toContain(id);
    expect(ids).not.toContain(wrong);
    expect(offers).toHaveLength(1);
    const { displayStoreProducts } = require('./storeProducts');
    expect(displayStoreProducts(offers)[0]).toMatchObject({ productIdentifier: id, priceString: 'live quote', tier: 'pro' });
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ enabled: true, verified: true, acknowledged: true }) });
    await expect(purchaseStoreProduct({ ...offers[0], productIdentifier: wrong }, session)).rejects.toThrow('not configured');
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
    NativePurchases.purchaseProduct.mockResolvedValue({ productIdentifier: id, jwsRepresentation: 'signed', purchaseToken: 'play' });
    await purchaseStoreProduct(offers[0], session);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({ productIdentifier: id }));
  });

  test.each([gold, appleGold])('restores and verifies %s before finishing the StoreKit transaction', async productIdentifier => {
    Capacitor.getPlatform.mockReturnValue('ios');
    NativePurchases.getPurchases.mockResolvedValue({
      purchases: [{
        productIdentifier,
        jwsRepresentation: 'apple-signed-transaction',
        transactionId: '200000000000001',
        needsFinish: true,
      }],
    });
    global.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, tier: 'pro', status: 'active' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        tier: 'pro', active: true,
        entitlements: [{ status: 'active', expiresAt: new Date(Date.now() + 86400000).toISOString() }],
      }) });

    const result = await restoreStorePurchases(session);
    expect(NativePurchases.configure).toHaveBeenCalledWith({ autoFinishTransactions: false });
    expect(NativePurchases.restorePurchases).toHaveBeenCalledTimes(1);
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/verify');
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
      platform: 'apple', jwsRepresentation: 'apple-signed-transaction',
    });
    expect(NativePurchases.finishTransaction).toHaveBeenCalledWith({ transactionId: '200000000000001' });
    expect(result.restoredCount).toBe(1);
    expect(result.entitlement.tier).toBe('pro');
  });

  test('a TestFlight verification outage keeps the receipt unfinished until Restore succeeds once', async () => {
    Capacitor.getPlatform.mockReturnValue('ios');
    const receipt = { productIdentifier: appleGold, transactionId: '10001', jwsRepresentation: 'signed-apple', needsFinish: true };
    NativePurchases.getUnfinishedTransactions.mockResolvedValue({ transactions: [receipt] });
    NativePurchases.getPurchases.mockResolvedValue({ purchases: [{ ...receipt, needsFinish: false }] });
    const expiresAt = '2099-01-01T00:00:00Z';
    global.fetch.mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: 'verification_unavailable' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, status: 'active', tier: 'pro', expiresAt }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        active: true, tier: 'pro', expiresAt, entitlements: [{ status: 'active', expiresAt, environment: 'sandbox' }],
      }) });
    await expect(syncStorePurchases(session)).rejects.toMatchObject({ code: 'verification_unavailable' });
    expect(NativePurchases.finishTransaction).not.toHaveBeenCalled();
    await expect(restoreStorePurchases(session)).resolves.toMatchObject({ restoredCount: 1, entitlement: { tier: 'pro' } });
    expect(global.fetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/purchases/verify', '/api/purchases/verify', '/api/purchases/entitlements',
    ]);
    expect(NativePurchases.finishTransaction).toHaveBeenCalledTimes(1);
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
  });

  test.each([null, { verified: 'false' }, { verified: true, error: 'inconsistent' }])(
    'an ambiguous successful HTTP response (%j) never finishes a StoreKit purchase', async result => {
      Capacitor.getPlatform.mockReturnValue('ios');
      NativePurchases.getUnfinishedTransactions.mockResolvedValue({ transactions: [
        { productIdentifier: appleGold, transactionId: '10001', jwsRepresentation: 'signed', needsFinish: true },
      ] });
      global.fetch.mockResolvedValueOnce({ ok: true, json: async () => result });
      await expect(syncStorePurchases(session)).rejects.toMatchObject({ code: 'verification_unavailable' });
      expect(NativePurchases.finishTransaction).not.toHaveBeenCalled();
    }
  );

  test('a changed signed payload for the same transaction is verified again, including revocations', async () => {
    Capacitor.getPlatform.mockReturnValue('ios');
    const receipt = { productIdentifier: appleGold, transactionId: '10001', jwsRepresentation: 'first', needsFinish: true };
    NativePurchases.getUnfinishedTransactions.mockResolvedValue({ transactions: [receipt] });
    NativePurchases.getPurchases.mockResolvedValue({ purchases: [{ ...receipt, jwsRepresentation: 'second', needsFinish: false }] });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, status: 'active' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, status: 'revoked' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tier: 'free', active: false }) });
    await expect(syncStorePurchases(session)).resolves.toMatchObject({ tier: 'free', active: false });
    expect(global.fetch.mock.calls.slice(0, 2).map(([, opts]) => JSON.parse(opts.body).jwsRepresentation)).toEqual(['first', 'second']);
    expect(NativePurchases.finishTransaction).toHaveBeenCalledTimes(1);
  });

  test('does not open checkout when the release gate is closed', async () => {
    Capacitor.getPlatform.mockReturnValue('ios');
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ enabled: false }) });
    await expect(purchaseStoreProduct('com.nasrinai.movo.pro.monthly', session)).rejects.toThrow('Subscriptions are not available yet');
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/config?platform=apple');
  });

  test('a checkout waiting for readiness cannot start after switching MOVO accounts', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    global.fetch.mockImplementationOnce(async () => {
      require('./supabaseClient').supabase.auth.getSession.mockResolvedValue({ data: { session: {
        access_token: 'other-token', user: { id: 'other-account' },
      } } });
      return { ok: true, json: async () => ({ enabled: true }) };
    });
    await expect(purchaseStoreProduct('com.nasrinai.movo.pro.monthly', session)).rejects.toThrow(/session changed/i);
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
  });

  test('maps Google Play base-plan identifiers to configured MOVO product IDs', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    NativePurchases.getProducts.mockResolvedValue({ products: [{
      identifier: 'platinum-annual',
      planIdentifier: 'com.nasrinai.movo.proplus.annual',
      title: 'MOVO Max Annual',
      priceString: '1999.00',
      offerToken: 'test-annual-offer',
    }] });
    const products = await getStoreProducts();
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      basePlanId: 'platinum-annual',
      priceString: '1999.00',
    });
  });

  test('loading Google Play prices waits for the in-flight native receipt query', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    let finishQuery;
    const queryStarted = new Promise(resolve => {
      NativePurchases.getUnfinishedTransactions.mockImplementation(() => new Promise(finish => {
        finishQuery = finish;
        resolve();
      }));
    });
    NativePurchases.getPurchases.mockResolvedValue({ purchases: [] });
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ tier: 'free' }) });
    const verifying = syncStorePurchases(session);
    await queryStarted;
    const loading = getStoreProducts();
    await new Promise(resolve => setTimeout(resolve, 0));
    const overlapped = NativePurchases.isBillingSupported.mock.calls.length > 0;
    finishQuery({ transactions: [] });
    await Promise.all([verifying, loading]);
    expect(overlapped).toBe(false);
    expect(NativePurchases.getProducts).toHaveBeenCalledTimes(1);
  });

  test('Google Play restore queries store receipts and refreshes the verified account entitlement', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    NativePurchases.getPurchases.mockResolvedValue({ purchases: [{
      productIdentifier: 'com.nasrinai.movo.pro.monthly', purchaseToken: 'restored-token',
    }] });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, acknowledged: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        tier: 'pro', entitlements: [{ status: 'active', expiresAt: '2099-01-01T00:00:00Z' }],
      }) });
    const result = await restoreStorePurchases(session);
    expect(result.restoredCount).toBe(1);
    expect(NativePurchases.restorePurchases).not.toHaveBeenCalled();
    expect(global.fetch.mock.calls.map(([url]) => url)).toEqual(['/api/purchases/verify', '/api/purchases/entitlements']);
  });

  test.each(['purchase_already_linked', 'purchase_account_mismatch'])('a %s receipt does not block restoring a valid receipt from the same store', async error => {
    Capacitor.getPlatform.mockReturnValue('android');
    NativePurchases.getPurchases.mockResolvedValue({ purchases: [
      { productIdentifier: 'com.nasrinai.movo.pro.monthly', purchaseToken: 'previous-owner' },
      { productIdentifier: 'com.nasrinai.movo.proplus.monthly', purchaseToken: 'current-owner' },
    ] });
    global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, acknowledged: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ tier: 'pro_plus' }) });
    await expect(restoreStorePurchases(session)).resolves.toMatchObject({ entitlement: { tier: 'pro_plus' } });
    expect(global.fetch.mock.calls).toHaveLength(3);
  });

  test('refuses an Android checkout that has only a product ID and no live quote', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) });
    await expect(purchaseStoreProduct('com.nasrinai.movo.proplus.annual', session)).rejects.toThrow('Refresh prices');
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
  });

  test('uses the same Android offer token as the displayed store price', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    Object.defineProperty(window, 'crypto', { configurable: true,
      value: { subtle: { digest: async () => new Uint8Array(32).buffer } } });
    NativePurchases.purchaseProduct.mockResolvedValue({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      purchaseToken: 'verified-token',
    });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verified: true, acknowledged: true, tier: 'pro_plus', status: 'active' }) });
    await purchaseStoreProduct({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      basePlanId: 'platinum-annual',
      priceString: '₱1,788.00',
      offerToken: 'exact-quoted-offer-token',
    }, session);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      planIdentifier: 'platinum-annual',
      offerToken: 'exact-quoted-offer-token',
    }));
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/config?platform=google');
  });

  test('an expired Play offer returns a refresh signal without verifying a purchase', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    Object.defineProperty(window, 'crypto', { configurable: true,
      value: { subtle: { digest: async () => new Uint8Array(32).buffer } } });
    const productIdentifier = 'com.nasrinai.movo.proplus.annual';
    NativePurchases.purchaseProduct.mockRejectedValueOnce(new Error('Offer token not found for product: ' + productIdentifier));
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) });
    await expect(purchaseStoreProduct({ productIdentifier, basePlanId: 'platinum-annual', offerToken: 'expired' }, session))
      .rejects.toMatchObject({ code: 'store_offer_changed' });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('refuses mismatched base plan on the displayed offer without opening checkout', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) });
    await expect(purchaseStoreProduct({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      basePlanId: 'monthly',
      offerToken: 'wrong-plan-offer',
    }, session)).rejects.toThrow('selected Google Play offer changed');
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
  });

  test('purchases Google subscription with the configured base plan and avoids duplicate acknowledgement', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { subtle: { digest: async () => new Uint8Array(32).buffer } },
    });
    NativePurchases.purchaseProduct.mockResolvedValue({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      purchaseToken: 'google-private-token',
      isAcknowledged: false,
    });
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ enabled: true }) }).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ verified: true, acknowledged: true, tier: 'pro_plus', status: 'active' }),
    });

    const result = await purchaseStoreProduct({
      productIdentifier: 'com.nasrinai.movo.proplus.annual', basePlanId: 'platinum-annual', offerToken: 'fresh-play-offer',
    }, session);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      productType: 'subs',
      planIdentifier: 'platinum-annual',
      autoAcknowledgePurchases: false,
    }));
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/config?platform=google');
    expect(NativePurchases.acknowledgePurchase).not.toHaveBeenCalled();
    expect(result.tier).toBe('pro_plus');
  });
});

test('Android catalog and native restore queries never overlap even when callbacks are asynchronous', async () => {
  jest.resetModules();
  const { NativePurchases } = require('@capgo/native-purchases');
  const { Capacitor } = require('@capacitor/core');
  const { getStoreProducts, syncStorePurchases } = require('./nativePurchases');
  Capacitor.getPlatform.mockReturnValue('android');
  const session = { access_token:'test', user:{id:'123e4567-e89b-42d3-a456-426614174000'} };
  require('./supabaseClient').supabase.auth.getSession.mockResolvedValue({ data: { session } });
  global.fetch = jest.fn().mockResolvedValue({ ok:true, json:async()=>({active:false}) });
  let active=0, maximum=0;
  const operation = value => async () => {
    active++; maximum=Math.max(active,maximum);
    await new Promise(resolve=>setTimeout(resolve,5)); active--; return value;
  };
  NativePurchases.configure.mockImplementation(operation(undefined));
  NativePurchases.isBillingSupported.mockImplementation(operation({isBillingSupported:true}));
  NativePurchases.getProducts.mockImplementation(operation({products:[
    { identifier:'monthly', planIdentifier:'com.nasrinai.movo.pro.monthly', priceString:'₱99', offerToken:'synthetic-quote' },
    { identifier:'wrong', planIdentifier:'com.nasrinai.movo.pro.annual', priceString:'₱950', offerToken:'mismatch' },
    { identifier:'platinum-annual', planIdentifier:'com.nasrinai.movo.proplus.annual', priceString:'₱1430' },
  ]}));
  NativePurchases.getUnfinishedTransactions.mockImplementation(operation({transactions:[]}));
  NativePurchases.getPurchases.mockImplementation(operation({purchases:[]}));
  const [first,second] = await Promise.all([getStoreProducts(),getStoreProducts(),syncStorePurchases(session)]);
  expect(maximum).toBe(1);
  expect(NativePurchases.getProducts).toHaveBeenCalledTimes(1);
  expect(first).toEqual(second);
  expect(first.map(p=>p.productIdentifier)).toEqual(['com.nasrinai.movo.pro.monthly']);
});

test('a settled native catalog failure reconnects once on Android without leaking native error text', async () => {
  jest.resetModules();
  const { NativePurchases } = require('@capgo/native-purchases');
  const { Capacitor } = require('@capacitor/core');
  const { getStoreProducts } = require('./nativePurchases');
  Capacitor.getPlatform.mockReturnValue('android');
  const log = jest.spyOn(console, 'info').mockImplementation(() => {});
  try {
    NativePurchases.getProducts.mockRejectedValueOnce(new Error('synthetic-private-token')).mockResolvedValueOnce({products:[{identifier:'monthly',planIdentifier:'com.nasrinai.movo.pro.monthly',priceString:'PHP 99',offerToken:'synthetic-quote'}]});
    expect(await getStoreProducts()).toHaveLength(1);
    expect(NativePurchases.getProducts).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(log.mock.calls)).not.toContain('synthetic');
  } finally { log.mockRestore(); }
});

test('stale Android quote never launches a second checkout or verifies a nonexistent transaction', async () => {
  jest.resetModules();
  const { NativePurchases } = require('@capgo/native-purchases');
  const { Capacitor } = require('@capacitor/core');
  const { purchaseStoreProduct } = require('./nativePurchases');
  Capacitor.getPlatform.mockReturnValue('android');
  Object.defineProperty(window, 'crypto', { configurable:true, value:{subtle:{digest:async()=>new Uint8Array(32).buffer}} });
  const session = {access_token:'session',user:{id:'123e4567-e89b-42d3-a456-426614174000'}};
  require('./supabaseClient').supabase.auth.getSession.mockResolvedValue({data:{session}});
  global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({enabled:true})});
  NativePurchases.purchaseProduct.mockRejectedValueOnce({code:'MB-OFFER-CHANGED',message:'private-token'});
  await expect(purchaseStoreProduct({productIdentifier:'com.nasrinai.movo.pro.monthly',basePlanId:'monthly',offerToken:'stale'}, session)).rejects.toMatchObject({code:'store_offer_changed'});
  expect(NativePurchases.purchaseProduct).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});


test('one checkout guard spans native sheet and server verification', async () => {
  jest.resetModules();
  const { NativePurchases } = require('@capgo/native-purchases');
  const { Capacitor } = require('@capacitor/core');
  const { purchaseStoreProduct } = require('./nativePurchases');
  const session = {access_token:'session',user:{id:'123e4567-e89b-42d3-a456-426614174000'}};
  require('./supabaseClient').supabase.auth.getSession.mockResolvedValue({data:{session}});
  Capacitor.getPlatform.mockReturnValue('android');
  Object.defineProperty(window, 'crypto', { configurable:true, value:{subtle:{digest:async()=>new Uint8Array(32).buffer}} });
  const quote = {productIdentifier:'com.nasrinai.movo.pro.monthly',basePlanId:'monthly',offerToken:'fictional-quote'};
  let finishVerification, notifyStarted;
  const verificationStarted = new Promise(resolve => { notifyStarted = resolve; });
  NativePurchases.purchaseProduct.mockResolvedValue({productIdentifier:quote.productIdentifier,purchaseToken:'fictional-receipt'});
  global.fetch = jest.fn().mockResolvedValueOnce({ok:true,json:async()=>({enabled:true})})
    .mockImplementationOnce(() => new Promise(resolve => { finishVerification=resolve; notifyStarted(); }));
  const first = purchaseStoreProduct(quote,session);
  await verificationStarted;
  try {
    await expect(purchaseStoreProduct(quote,session)).rejects.toThrow('Please wait');
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledTimes(1);
  } finally {
    finishVerification({ok:true,json:async()=>({verified:true,acknowledged:true})});
    await first;
  }
});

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
  const session = { access_token: 'session-token', user: { id: '123e4567-e89b-42d3-a456-426614174000' } };

  beforeEach(() => {
    jest.resetModules();
    global.fetch = jest.fn();
    ({ NativePurchases } = require('@capgo/native-purchases'));
    ({ Capacitor } = require('@capacitor/core'));
    ({ restoreStorePurchases, purchaseStoreProduct, getStoreProducts } = require('./nativePurchases'));
  });

  afterEach(() => jest.restoreAllMocks());

  test('restores native entitlements, verifies each purchase, then finishes the StoreKit transaction', async () => {
    Capacitor.getPlatform.mockReturnValue('ios');
    NativePurchases.getPurchases.mockResolvedValue({
      purchases: [{
        productIdentifier: 'com.nasrinai.movo.pro.monthly',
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

  test('does not open checkout when the release gate is closed', async () => {
    Capacitor.getPlatform.mockReturnValue('ios');
    global.fetch.mockResolvedValue({ ok: true, json: async () => ({ enabled: false }) });
    await expect(purchaseStoreProduct('com.nasrinai.movo.pro.monthly', session)).rejects.toThrow('Subscriptions are not available yet');
    expect(NativePurchases.purchaseProduct).not.toHaveBeenCalled();
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/config?platform=apple');
  });

  test('maps Google Play base-plan identifiers to configured MOVO product IDs', async () => {
    Capacitor.getPlatform.mockReturnValue('android');
    NativePurchases.getProducts.mockResolvedValue({ products: [{
      identifier: 'annual',
      planIdentifier: 'com.nasrinai.movo.proplus.annual',
      title: 'MOVO Max Annual',
      priceString: '1999.00',
      offerToken: 'test-annual-offer',
    }] });
    const products = await getStoreProducts();
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      basePlanId: 'annual',
      priceString: '1999.00',
    });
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
      basePlanId: 'annual',
      priceString: '₱1,788.00',
      offerToken: 'exact-quoted-offer-token',
    }, session);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      planIdentifier: 'annual',
      offerToken: 'exact-quoted-offer-token',
    }));
    expect(global.fetch.mock.calls[0][0]).toBe('/api/purchases/config?platform=google');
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

    const result = await purchaseStoreProduct('com.nasrinai.movo.proplus.annual', session);
    expect(NativePurchases.purchaseProduct).toHaveBeenCalledWith(expect.objectContaining({
      productIdentifier: 'com.nasrinai.movo.proplus.annual',
      productType: 'subs',
      planIdentifier: 'annual',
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
    { identifier:'annual', planIdentifier:'com.nasrinai.movo.proplus.annual', priceString:'₱1430' },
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
  global.fetch = jest.fn().mockResolvedValue({ok:true,json:async()=>({enabled:true})});
  NativePurchases.purchaseProduct.mockRejectedValueOnce({code:'MB-OFFER-CHANGED',message:'private-token'});
  await expect(purchaseStoreProduct({productIdentifier:'com.nasrinai.movo.pro.monthly',basePlanId:'monthly',offerToken:'stale'}, {access_token:'session',user:{id:'123e4567-e89b-42d3-a456-426614174000'}})).rejects.toMatchObject({code:'MB-OFFER-CHANGED'});
  expect(NativePurchases.purchaseProduct).toHaveBeenCalledTimes(1);
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

import {recoverCatalogRead,inspectCatalog,safeBillingDiagnostic,createCheckoutGuard} from './billingCatalog';
import { STORE_PRODUCTS } from './storeProducts';
const config=[{productIdentifier:'pro.monthly',basePlanId:'monthly',period:'monthly'},{productIdentifier:'pro.annual',basePlanId:'annual',period:'annual'}];
test('read retries once only after rejection',async()=>{let calls=0;const events=[];const value=await recoverCatalogRead(async()=>{events.push(++calls);if(calls===1)throw Error('transient');return 42},async ms=>events.push(ms));expect(value).toBe(42);expect(events).toEqual([1,350,2])});
test('unsupported does not retry; repeated failure stops',async()=>{let calls=0;await expect(recoverCatalogRead(async()=>{calls++;throw Object.assign(Error(),{code:'MB-UNSUPPORTED'})},async()=>{})).rejects.toThrow();expect(calls).toBe(1);calls=0;await expect(recoverCatalogRead(async()=>{calls++;throw Error()},async()=>{})).rejects.toThrow();expect(calls).toBe(2)});
test('unsettled native promise never starts second operation',async()=>{let calls=0,resolve;const pending=recoverCatalogRead(()=>{calls++;return new Promise(r=>resolve=r)},async()=>{});await Promise.resolve();expect(calls).toBe(1);resolve([]);await pending;expect(calls).toBe(1)});
test('Android exact plan and token validation, duplicate rows not overcounted',()=>{const good={identifier:'monthly',planIdentifier:'pro.monthly',priceString:'99',offerToken:'secret'};const result=inspectCatalog(config,[good,good,{...good,identifier:'annual'},{...good,offerToken:''},{...good,priceString:''},{...good,planIdentifier:'unknown'}],'android');expect(result.products).toHaveLength(1);expect(result.diagnostic).toEqual({code:'MB-PARTIAL',matched:1,expected:2,unknownProduct:1,wrongBasePlan:1,missingPrice:1,missingOffer:1})});
test('iOS exact identifiers and localized prices, no Android token required',()=>{const result=inspectCatalog(config,[{identifier:'pro.monthly',priceString:'99',price:99,currencyCode:'PHP',subscriptionPeriod:{unit:2,numberOfUnits:1}},{identifier:'pro.annual',priceString:'999',price:999,currencyCode:'PHP',subscriptionPeriod:{unit:3,numberOfUnits:1}}],'ios');expect(result.diagnostic.code).toBe('MB-READY');expect(result.products).toHaveLength(2)});
test('iOS does not advertise an absent or mismatched billing period as a configured monthly plan', () => {
  const base = { identifier: 'pro.monthly', priceString: '₱99', price: 99, currencyCode: 'PHP' };
  expect(inspectCatalog(config, [base, { ...base, subscriptionPeriod: { unit: 3, numberOfUnits: 1 } }], 'ios').products).toEqual([]);
});
test('diagnostics drop raw values and untrusted error codes',()=>{const result=safeBillingDiagnostic('secret','secret',{matched:1,offerToken:'secret',unknownProduct:'secret'});expect(result).toEqual({platform:'unknown',code:'MB-READ-FAILED',matched:1});expect(JSON.stringify(result)).not.toContain('secret')});
test('checkout lock rejects overlap and releases after completion or failure',async()=>{const guard=createCheckoutGuard();let release;const first=guard(()=>new Promise(r=>release=r));await expect(guard(()=>42)).rejects.toThrow();release(1);expect(await first).toBe(1);await expect(guard(()=>Promise.reject(Error('failed')))).rejects.toThrow();expect(await guard(()=>42)).toBe(42)});

test('Android base plan remains purchasable with or without an eligible promotion, independent of order', () => {
  const base = { identifier:'monthly', planIdentifier:'pro.monthly', priceString:'99', offerToken:'base', offerId:null };
  const promo = { ...base, offerId:'promo', offerToken:'promo', priceString:'19' };
  for (const raw of [[promo, base], [base, promo], [base], [{ ...base, offerId:undefined }]]) {
    expect(inspectCatalog(config, raw, 'android').products.map(p => [p.offerToken,p.priceString])).toEqual([['base','99']]);
  }
  expect(inspectCatalog(config,[promo],'android').products).toEqual([]);
});

test('Android accepts all four active Play Console base plans and uses their own tokens', () => {
  const basePlans = [
    ['pro.monthly', 'monthly', '₱99.00'],
    ['pro.annual', 'gold-annual', '₱950.00'],
    ['proplus.monthly', 'platinum-monthly', '₱149.00'],
    ['proplus.annual', 'platinum-annual', '₱1,788.00'],
  ].map(([product, identifier, priceString]) => ({
    planIdentifier: `com.nasrinai.movo.${product}`, identifier, priceString, offerToken: `base-${identifier}`,
  }));
  const eligibilityOffer = { ...basePlans[2], offerId: 'platinum-first-month', offerToken: 'eligible-offer', priceString: '₱99.00' };
  const result = inspectCatalog(STORE_PRODUCTS, [eligibilityOffer, ...basePlans], 'android');
  expect(result.diagnostic).toMatchObject({ code: 'MB-READY', matched: 4, wrongBasePlan: 0 });
  expect(result.products.map(product => product.offerToken)).toEqual(basePlans.map(product => product.offerToken));
});

const gold = {
  planIdentifier: 'com.nasrinai.movo.pro.monthly', identifier: 'monthly', price: 99,
  priceString: '₱99', currencyCode: 'PHP', subscriptionPeriod: { numberOfUnits: 1, unit: 2 },
  offerToken: 'paid',
};
const intro = { type: 0, price: 0, paymentMode: 0, numberOfPeriods: 1, subscriptionPeriod: { numberOfUnits: 1, unit: 2 } };
const free = { ...gold, offerId: 'free-month', offerToken: 'trial', introductoryPrice: { ...intro, identifier: 'free-month' } };
const catalog = (rows, platform = 'android') => inspectCatalog(STORE_PRODUCTS, rows, platform).products;
test('Gold uses the eligible Play free month token in either order and retains the renewal quote', () => {
  for (const rows of [[gold, free], [free, gold], [free]]) {
    expect(catalog(rows)).toEqual([expect.objectContaining({ freeMonth: true, priceString: '₱99', offerToken: 'trial' })]);
  }
});
test('malformed, ambiguous, paid, wrong period and Platinum promotions cannot advertise free Gold', () => {
  for (const change of [
    { offerToken: '' }, { price: 0 }, { introductoryPrice: { ...intro, price: 1 } },
    { introductoryPrice: { ...intro, paymentMode: 2 } }, { introductoryPrice: { ...intro, numberOfPeriods: 2 } },
    { introductoryPrice: { ...intro, subscriptionPeriod: { unit: 1, numberOfUnits: 1 } } },
    { identifier: 'wrong' }, { subscriptionPeriod: { numberOfUnits: 1, unit: 3 } },
    { planIdentifier: 'com.nasrinai.movo.proplus.monthly', identifier: 'platinum-monthly' },
  ]) expect(catalog([gold, { ...free, ...change }]).map(p => p.offerToken)).toEqual(['paid']);
  expect(catalog([gold, free, { ...free, offerToken: 'other' }]).map(p => p.offerToken)).toEqual(['paid']);
});
test.each([undefined, 0, 1, 2])('StoreKit trial requires affirmative account eligibility (%s)', introEligibility => {
  const apple = { ...gold, identifier: gold.planIdentifier, introductoryPrice: intro, introEligibility };
  expect(Boolean(catalog([apple], 'ios')[0].freeMonth)).toBe(introEligibility === 2);
});

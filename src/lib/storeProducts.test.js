import { annualSavingPercent, displayStoreProducts } from './storeProducts';

test('only current store quotes can supply paid prices or savings', () => {
  const productIdentifier = 'com.nasrinai.movo.pro.monthly';
  localStorage.setItem('movo.store-prices.v1', JSON.stringify([{ productIdentifier, priceString: '$2.99' }]));
  try {
    const rows = displayStoreProducts([{ productIdentifier, priceString: ' ' }]);
    expect(rows).toHaveLength(4);
    expect(rows.every(row => !row.priceString && row.price == null)).toBe(true);
    expect(annualSavingPercent([{ monthly: rows[0], annual: rows[1] }])).toBe(0);
    const live = displayStoreProducts([{ productIdentifier, priceString: '$3.99' }]);
    expect(live[0]).toMatchObject({ priceString: '$3.99', priceSource: 'store' });
    expect(live.slice(1).every(row => !row.priceString)).toBe(true);
  } finally {
    localStorage.removeItem('movo.store-prices.v1');
  }
});

test('with store prices the figure comes from them, so the claim matches what the store charges', () => {
  // Priced at 80% of twelve months: 199 × 12 × 0.8 = 1,910.40.
  expect(annualSavingPercent([{ monthly: { price: 199, currencyCode: 'PHP', priceSource: 'store' }, annual: { price: 1910.4, currencyCode: 'PHP', priceSource: 'store' } }])).toBe(20);
  // A store set to a different price shows its real saving (the best across plans), never the policy number.
  expect(annualSavingPercent([{ monthly: { price: 349, currencyCode: 'PHP', priceSource: 'store' }, annual: { price: 3490, currencyCode: 'PHP', priceSource: 'store' } }, { monthly: { price: 199, currencyCode: 'PHP', priceSource: 'store' }, annual: { price: 2388, currencyCode: 'PHP', priceSource: 'store' } }])).toBe(17);
  // No real saving: nothing to claim.
  expect(annualSavingPercent([{ monthly: { price: 100, currencyCode: 'PHP', priceSource: 'store' }, annual: { price: 1200, currencyCode: 'PHP', priceSource: 'store' } }])).toBe(0);
  expect(annualSavingPercent([{ monthly: { price: 100, currencyCode: 'PHP', priceSource: 'store' }, annual: { price: 1500, currencyCode: 'PHP', priceSource: 'store' } }])).toBe(0);
});

test('mixed currencies, partial store responses and mixed quote sources never advertise savings', () => {
  const monthly = { price: 99, currencyCode: 'PHP', priceSource: 'reference' };
  expect(annualSavingPercent([{ monthly, annual: { price: 20, currencyCode: 'USD', priceSource: 'store' } }])).toBe(0);
  expect(annualSavingPercent([{ monthly, annual: { price: 950.4, currencyCode: 'PHP', priceSource: 'store' } }])).toBe(0);
});

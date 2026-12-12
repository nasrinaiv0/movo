import { PRIMARY, GROUPS, NEEDS_REVIEW, categoryId, categoryOf, categoryFullLabel, subcategoriesFor, guessCategory, buildCategoryMemory, RULES } from './categories';

test('the quick picker has the 12 compact categories and every detailed group belongs to one', () => {
  expect(PRIMARY.map(p => p.label)).toEqual(['Food & Dining', 'Transportation', 'Housing & Home', 'Bills & Utilities', 'Shopping', 'Health & Medical', 'Personal Care', 'Entertainment', 'Travel', 'Education', 'Financial & Debt', 'Other']);
  expect(GROUPS).toHaveLength(22);
  const ids = new Set(PRIMARY.map(p => p.id));
  GROUPS.forEach(g => expect(ids.has(g.primary)).toBe(true));
  expect(subcategoriesFor('other').map(g => g.group)).toEqual(['family', 'pets', 'work', 'business', 'gifts', 'government', 'misc']);
});

test('older labels and any label resolve to stable ids; custom text is kept', () => {
  expect(categoryId('Food & drinks')).toBe('food');
  expect(categoryId('Groceries')).toBe('food:groceries');
  expect(categoryId('Transport')).toBe('transport');
  expect(categoryId('ride-hailing')).toBe('transport:ride_hailing');
  expect(categoryId('transport:ride_hailing')).toBe('transport:ride_hailing');
  expect(categoryId('transport:not_a_sub')).toBe('');
  const custom = categoryOf('Bad debt');
  expect(custom).toMatchObject({ custom: true, primary: 'other', label: 'Bad debt' });
  expect(categoryOf('digital:ai_subscriptions')).toMatchObject({ primary: 'bills', label: 'Bills & Utilities', subLabel: 'AI Subscriptions' });
  expect(categoryOf('income')).toMatchObject({ primary: 'income', label: 'Income' });
  expect(categoryFullLabel('food:coffee_and_tea')).toBe('Food & Dining · Coffee & Tea');
});

test('auto-categorization is specific when clear and asks for review when not', () => {
  RULES.forEach(([id]) => expect(categoryId(id)).toBe(id));
  expect(guessCategory('Grab ride to Makati')).toBe('transport:ride_hailing');
  expect(guessCategory('GrabFood order')).toBe('food:food_delivery');
  expect(guessCategory('Meralco October')).toBe('bills:electricity');
  expect(guessCategory('Netflix')).toBe('entertainment:streaming_entertainment');
  expect(guessCategory('PhilHealth contribution')).toBe('government:government_contributions');
  expect(guessCategory('Jollibee and Shell')).toBe(NEEDS_REVIEW); // two categories: review, not a guess
  expect(guessCategory('Something new')).toBe(NEEDS_REVIEW);
});

test('every multilingual word list points at a real category', () => {
  // eslint-disable-next-line global-require
  const { CATEGORY_WORDS } = require('./categoryWords');
  Object.keys(CATEGORY_WORDS).forEach(id => expect(categoryId(id)).toBe(id));
});

test('auto-categorization understands everyday words in all 12 MOVO languages', () => {
  const cases = [
    // English and Filipino
    ['Monthly rent', 'housing:rent'], ['Bayad sa upa', 'housing:rent'], ['Pasalubong for Lola', 'shopping:gifts'], ['Uber Eats dinner', 'food:food_delivery'],
    // Spanish
    ['Almuerzo con amigos', 'food:restaurants'], ['Supermercado del mes', 'food:groceries'], ['Gasolinera Repsol', 'transport:fuel_gas'], ['Farmacia', 'health:medicine_and_pharmacy'], ['Alquiler de diciembre', 'housing:rent'],
    // French (accents optional)
    ['Boulangerie', 'food:bakery'], ['Loyer décembre', 'housing:rent'], ['Pharmacie du centre', 'health:medicine_and_pharmacy'], ['Electricite', 'bills:electricity'],
    // German
    ['Bäckerei Müller', 'food:bakery'], ['Miete Dezember', 'housing:rent'], ['Tankstelle', 'transport:fuel_gas'], ['Straßenbahn', 'transport:public_transportation'], ['Apotheke', 'health:medicine_and_pharmacy'],
    // Italian
    ['Pranzo al ristorante', 'food:restaurants'], ['Affitto', 'housing:rent'], ['Bolletta della luce', 'bills:electricity'], ['Benzina', 'transport:fuel_gas'],
    // Portuguese
    ['Aluguel do apartamento', 'housing:rent'], ['Padaria', 'food:bakery'], ['Conta de luz', 'bills:electricity'], ['Farmácia', 'health:medicine_and_pharmacy'],
    // Chinese
    ['午餐', 'food:restaurants'], ['交房租', 'housing:rent'], ['打车回家', 'transport:taxi'], ['电费', 'bills:electricity'], ['宠物医院', 'pets:veterinary_care'],
    // Japanese
    ['家賃', 'housing:rent'], ['コンビニでお昼', 'food:convenience_stores'], ['電気代', 'bills:electricity'], ['タクシー代', 'transport:taxi'], ['動物病院', 'pets:veterinary_care'],
    // Korean (particles after the word still match)
    ['점심값', 'food:restaurants'], ['월세', 'housing:rent'], ['커피를 샀다', 'food:coffee_and_tea'], ['택시', 'transport:taxi'], ['약국', 'health:medicine_and_pharmacy'],
    // Arabic (with and without the article)
    ['إيجار الشقة', 'housing:rent'], ['المطعم', 'food:restaurants'], ['فاتورة الكهرباء', 'bills:electricity'], ['صيدلية', 'health:medicine_and_pharmacy'],
    // Hindi
    ['घर का किराया', 'housing:rent'], ['पेट्रोल', 'transport:fuel_gas'], ['बिजली बिल', 'bills:electricity'], ['दवाई', 'health:medicine_and_pharmacy'],
  ];
  cases.forEach(([text, id]) => expect([text, guessCategory(text)]).toEqual([text, id]));
});

test('multilingual words stay whole-word and do not guess from look-alikes', () => {
  expect(guessCategory('Parental leave')).toBe(NEEDS_REVIEW); // "rent" only as a word
  expect(guessCategory('Current account')).toBe(NEEDS_REVIEW);
  expect(guessCategory('Te quiero')).toBe(NEEDS_REVIEW);
  expect(guessCategory('बस इतना ही')).toBe(NEEDS_REVIEW); // बस also means "just"
  expect(guessCategory('Visa payment')).toBe(NEEDS_REVIEW);
  expect(guessCategory('Farmacia y gasolinera')).toBe(NEEDS_REVIEW); // two categories: review
});

test('the person\'s own earlier choice for the same description wins', () => {
  const memory = buildCategoryMemory([
    { type: 'expense', merchant: 'Tita Merly', category: 'family:family_support' },
    { type: 'expense', merchant: 'Tita Merly', category: 'food' }, // older record: newest choice wins
    { type: 'expense', merchant: 'Kiosk', category: 'Snacks run' },
    { type: 'expense', merchant: 'Mystery', category: NEEDS_REVIEW },
    { type: 'income', merchant: 'Salary', category: 'income' },
  ]);
  expect(guessCategory('tita merly', { memory })).toBe('family:family_support');
  expect(guessCategory('KIOSK', { memory })).toBe('Snacks run');
  expect(guessCategory('Mystery', { memory })).toBe(NEEDS_REVIEW);
  expect(guessCategory('Farmacia', { memory })).toBe('health:medicine_and_pharmacy');
});

test('recognizes new expenses and mixed languages independently of the interface language', () => {
  for (const [text, id] of [
    ['EV charging ₱450', 'transport:ev_charging'], ['充电桩', 'transport:ev_charging'],
    ['refill ng tubig', 'food:water_refills'], ['mental health', 'health:mental_health'],
    ['Paayos ng aircon', 'housing:appliance_repair'], ['Paket data', 'bills:mobile_data'],
    ['clases particulares', 'education:tutoring'], ['Paniudto sa Cebu', 'food:restaurants'],
    ['ค่าไฟเดือนนี้', 'bills:electricity'], ['Обед 500', 'food:restaurants'],
    ['Gastos sa cà phê', 'food:coffee_and_tea'], ['বাড়ি ভাড়া', 'housing:rent'],
    ['Kahve ve taksi', NEEDS_REVIEW], ['Electric vehicle charging and coffee', NEEDS_REVIEW],
  ]) expect([text, guessCategory(text)]).toEqual([text, id]);
});

test('uses saved detail ids, custom labels and punctuation-insensitive memory in any script', () => {
  const memory = buildCategoryMemory([
    { type: 'expense', merchant: 'শুক্রবারের বাজার!', category: 'Food & Dining', categoryId: 'food:groceries' },
  ]);
  expect(guessCategory('শুক্রবারের বাজার', { memory })).toBe('food:groceries');
  expect(guessCategory('እንጀራ', { categorySuggestions: ['እንጀራ'] })).toBe('እንጀራ');
  expect(categoryOf('constructor')).toMatchObject({ custom: true });
  expect(categoryOf('food:groceries:Friday')).toMatchObject({ custom: true });
});

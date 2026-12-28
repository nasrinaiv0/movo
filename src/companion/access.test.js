import { allowances, editionOf } from './access';

const { platinumAccess, approvedEdition } = require('../../api/lib/platinum');
const now = Date.UTC(2026, 1, 12);
const expiresAt = new Date(now + 100000).toISOString();
const base = { active:true, tier:'pro_plus', expiresAt };
const table = { fixture: { edition:'platinum', tier:'pro_plus', basePlanId:'fixture', period:'annual' } };
const row = { tier:'pro_plus', product_id:'fixture', platform:'apple', status:'active', environment:'production', expires_at:expiresAt };
const access = changes => platinumAccess(base, [{...row,...changes}], now, table);
test('existing products, badge and old manual tiers never authorize another login', () => {
  const catalog = require('../lib/store-products.json');
  Object.entries(catalog).filter(([,value]) => !value.edition).forEach(([sku, value])=>{
    for (const id of new Set([sku, value.appleProductId || sku])) {
      expect(approvedEdition(id,{[id]:table.fixture})).toBe(false);
    }
  });
  expect(editionOf({...base, tier:'platinum'},now)).toBe('free');
  expect(allowances({...base, badge:'platinum'},now)).toMatchObject({ signs:12, profiles:1, platinum:false });
  expect(platinumAccess(base,[row],now)).toBeNull();
});
test.each([{status:'revoked'},{status:'expired'},{status:'canceled'},{platform:'unknown'},
  {tier:'pro'},{environment:'sandbox'},{product_id:'__proto__'},{expires_at:new Date(now).toISOString()}])(
  'invalid account capability fails closed %o', changes=>expect(access(changes)).toBeNull());
test('earlier edition expiration leaves the underlying plan intact and stale access expires locally', () => {
  const end = new Date(now + 500).toISOString();
  const companion = access({platform:'google',status:'grace_period',expires_at:end});
  expect(companion).toEqual({edition:'platinum', expiresAt:end});
  const value = {...base,companion};
  expect(allowances(value,now)).toMatchObject({edition:'platinum',profiles:3,widgets:24,twin:true});
  expect(editionOf(value,now+500)).toBe('pro_plus');
  expect(allowances(value,now+100000)).toMatchObject({edition:'free',profiles:1,widgets:5,rescue:true});
  expect(allowances({...base,tier:'pro',companion},now)).toMatchObject({edition:'pro',signs:5,widgets:15,profiles:1});
  expect(platinumAccess({...base,active:false},[row],now,table)).toBeNull();
});

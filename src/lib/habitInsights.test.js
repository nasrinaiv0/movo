import { candidatesFor, rankInsights, scoreInsight, canOfferBriefing } from './habitInsights';

const now = new Date(2026, 2, 8, 13);
const scope = { owner: null, generation: 1, today: '2026-03-08', permitted: true, enabled: true, visible: true };
const inputs = {
  renewals: [{ next: '2026-03-09', name: 'Private merchant' }],
  limits: [{ spent: 85, monthly_limit: 100, level: 'warn' }],
  plans: [{ saved: 200, target: 200 }],
};
const candidates = candidatesFor(scope, inputs);
const select = (changes, rows = candidates) => rankInsights({ ...scope, ...changes }, rows);

test('scores exactly, clamps and applies the display threshold', () => {
  const all = { relevance:100, urgency:100, practicalBenefit:100, confidence:100, fatigue:0 };
  expect(scoreInsight(all)).toBe(100);
  expect(scoreInsight({...all, fatigue:100})).toBe(80);
  expect(scoreInsight({...all, relevance:0, urgency:0, practicalBenefit:0, fatigue:100})).toBe(0);
  const at = n => ({...candidates[0], relevance:n, urgency:n, practicalBenefit:n, confidence:n});
  expect(select({}, [at(44)])).toEqual([]);
  expect(select({}, [at(45)])[0].priority).toBe('normal');
  expect(select({}, [at(70)])[0].priority).toBe('high');
  expect(select({}, [at(NaN), at(Infinity), at(-1), at(101)])).toEqual([]);
});

test('uses verified local summaries, strips raw details and caps at three', () => {
  expect(select({})).toHaveLength(3);
  expect(JSON.stringify(candidates)).not.toMatch(/Private merchant|200|monthly_limit/);
  expect(select({}, [...candidates, {...candidates[0], id:'more', dedupeKey:'more'}])).toHaveLength(3);
  expect(candidatesFor(scope, {})).toEqual([]);
  expect(candidatesFor(scope, {renewals:[{next:'2026-02-30'}, {next:'2026-03-16'}],
    limits:[{level:'warn', spent:NaN, monthly_limit:1}], plans:[{saved:0,target:0}]})).toEqual([]);
});

test('filters before stable ordering and deduplication', () => {
  const make = (id, dueAt, dedupeKey=id) => ({...candidates[0],id,dueAt,dedupeKey});
  const rows = [make('z','2026-03-12'),make('b','2026-03-09'),make('a','2026-03-09'),make('skip','2026-03-12','a')];
  expect(select({}, rows).map(x=>x.id)).toEqual(['a','b','z']);
  expect(select({}, [...rows].reverse())).toEqual(select({}, rows));
  expect(select({dismissed:['a'],completed:['b'],snoozed:{z:'2026-03-09'}},rows)).toEqual([]);
  expect(select({snoozed:{a:scope.today}},rows)).toHaveLength(3);
});

test('rejects stale, invalid, masked, opted-out and mismatched owner generations offline', () => {
  for (const patch of [{today:'2026-03-09'}, {today:'bad'}, {owner:'A'}, {enabled:false}, {permitted:false}, {visible:false}]) {
    expect(select(patch)).toEqual([]);
  }
  const a = candidatesFor({...scope,owner:'A'}, inputs);
  expect(select({owner:'B'},a)).toEqual([]);
  expect(select({owner:'A',generation:3},a)).toEqual([]);
  expect(select({owner:'A'},a)).toHaveLength(3);
  expect(select({}, [{...candidates[0],expiresAt:'not a date'}])).toEqual([]);
});

test('respects local quiet hours, opt-in Monday cadence and same-day replay', () => {
  expect(canOfferBriefing(now, 'daily', '')).toBe(true);
  expect(canOfferBriefing(now, 'daily', scope.today)).toBe(false);
  expect(canOfferBriefing(now, 'off', '')).toBe(false);
  expect(canOfferBriefing(now, 'weekly', '')).toBe(false);
  expect(canOfferBriefing(new Date(2026,2,9,7), 'weekly', '')).toBe(true);
  for (const hour of [0,6,22,23]) expect(canOfferBriefing(new Date(2026,2,8,hour),'daily','')).toBe(false);
  expect(canOfferBriefing(new Date(NaN), 'daily', '')).toBe(false);
});

test('requires the active record owner even after cloud activation', () => {
  const { matchesWorkspace } = require('./habitInsights');
  expect(matchesWorkspace('B','B','A',true)).toBe(false);
  expect(matchesWorkspace(null,null,null,true)).toBe(false);
  expect(matchesWorkspace(null,null,null,false)).toBe(true);
  expect(matchesWorkspace('B','B','B',false)).toBe(true);
  expect(matchesWorkspace('A','B','A',true)).toBe(false);
});

test('rounding cannot trigger an early limit suggestion', () => {
  expect(candidatesFor(scope,{ limits:[{ spent:79.5, monthly_limit:100, alert_percent:80, level:'warn' }] })).toEqual([]);
});

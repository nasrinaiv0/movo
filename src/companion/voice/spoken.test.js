import { spokenEntry } from './spoken';
import { readShortcutDraft, shortcutForm } from '../../lib/shortcutDraft';
const now=new Date(2026,11,16,18);
const entry=text=>spokenEntry(text,now);
test.each([
  ['Hey Siri, log 250 pesos for lunch in MOVO.',250,'PHP','lunch','expense'],
  ['I received my salary of 35,000 pesos.',35000,'PHP','Salary','income'],
  ['Nagbayad ako ng 500 pesos sa Meralco.',500,'PHP','Meralco','expense'],
  ['Gasté 29,50 euros en taxi',29.5,'EUR','taxi','expense'],
  ['J’ai payé 25 euros pour le taxi',25,'EUR','le taxi','expense'],
  ['支出 200 円 ランチ',200,'JPY','ランチ','expense'],
  ['收到 300 元 奖金',300,'CNY','奖金','income'],
  ['Recebi 80 USD de Sara',80,'USD','Sara','income'],
  ['دفعت 25 EUR في مقهى',25,'EUR','مقهى','expense'],
  ['지출 12000원 점심',12000,'KRW','점심','expense'],
  ['खर्च 350 रुपये भोजन',350,'INR','भोजन','expense'],
  ['Ich bezahlte 20 EUR für Kaffee',20,'EUR','Kaffee','expense'],
  ['Ho speso 10 euro per pane',10,'EUR','pane','expense'],
])('one local draft, %s',(text,amount,currency,merchant,type)=>{
  expect(entry(text)).toMatchObject({ok:true,amount,currency,merchant,type});
});
test('date, time, notes and recurrence remain review fields with no schedule or hidden record ID',()=>{
  const request={kind:'voice',text:'I paid 500 pesos for Meralco using Cash on 2026-12-11 at 2:45 pm monthly note power'};
  const draft=readShortcutDraft(request,now);
  expect(draft).toMatchObject({ok:true,merchant:'Meralco',accountHint:'Cash',note:'power · monthly'});
  const form=shortcutForm(draft,[{id:'cash',currency:'PHP',name:'Cash'}]);
  expect(form).toMatchObject({time:'14:45:00',occurred_at:'2026-12-11',account_id:'cash',note:'power · monthly'});
  expect(form.schedule_id).toBeUndefined();
  expect(form.id).toBeUndefined();
});
test.each(['I paid 2 PHP and 3 USD for rice','I paid 3.5 JPY for a meal','I spent 60 for lunch on 2026-02-30','I spent 100 PHP for milk at 25:00','I spent 5 for a bag note OTP 1234','I did not buy 30 pesos of food','I spent 14 pesos USD for lunch'])(
 'rejects ambiguous speech %s',text=>expect(entry(text).ok).toBe(false));

import { answerChoice, answerQuestion, localQuestion, spokenAnswer } from './answer';
import { readShortcutDraft, validShortcutAccounts } from '../../lib/shortcutDraft';

const frame=Object.freeze({
  today:'2026-03-12',code:'PHP',cash:45044,worth:65000,debt:5000,reserved:7000,
  money:n=>'PHP '+(n/100).toFixed(2),current:{income:150000,spending:2020},goals:[],plans:[],budgets:[],
  rows:[
    {type:'income',day:'2026-03-01',amount:150000},
    {type:'expense',day:'2026-03-01',amount:1000,category:'Market'},
    {type:'expense',day:'2026-03-12',amount:1020,category:'Private category'},
    {type:'expense',day:'2026-02-22',amount:5000,category:'Taxi'},
  ],
  obligations:[{name:'Private bill',day:'2026-03-15',due:10000},{name:'Late',day:'2026-03-01',due:2000},{name:'Next',day:'2026-03-19',due:70000}],
});
const ask=(q,previous)=>answerQuestion(frame,q,previous,new Date(2026,2,12));
test('Filipino and English actuals support a contextual follow-up with a civil month boundary',()=>{
  const result=ask('Magkano ang nagastos ko ngayong buwan?');
  expect(result.rows[0].value).toBe('PHP 20.20');
  expect(result.chart.at(-1).amount).toBe(1020);
  expect(ask('And last month?',result).rows[0].value).toBe('PHP 50.00');
  expect(ask('And last month?').rows).toEqual([]);
  expect(ask('How much did I spend today in MOVO?').rows[0].value).toBe('PHP 10.20');
  expect(ask('How much income this month?').rows[0].value).toBe('PHP 1500.00');
  expect(spokenAnswer(result)).not.toContain('Private category');
});
test('seven days of known charges and arrears, with a floored daily estimate',()=>{
  const result=ask('How much money can I spend this week?');
  expect(result.rows.map(r=>r.value)).toEqual(['PHP 450.44','PHP 120.00','PHP 330.44','PHP 47.20']);
  expect(spokenAnswer(result)).not.toContain('Private bill');
  expect(ask('And for 30 days?',result)).toMatchObject({topic:'allowance',days:30});
  expect(ask('How much can I spend in 30 days?').rows.at(-1).value).toBe('PHP 0.00');
  expect(ask('Show my upcoming bills.').details).toHaveLength(3);
});
test.each([
 ['I received my salary of 35,000 pesos.','review'],
 ['Nagbayad ako ng 500 pesos sa Meralco','review'],
 ['Open my business account in MOVO','accounts'],
 ['Can I afford a new phone for 20000?','purchase'],
 ['Start financial planning with MOVO.','planning'],
 ['I want to retire early','retire'],
 ['¿Cuánto gasté hoy? ',undefined],
])('only offers an explicit next step for %s',(q,action)=>expect(ask(q).action).toBe(action));
test.each(['¿Cuánto gasté hoy?','Wie hoch sind meine Ausgaben heute?','Quanto ho speso oggi?', 'Combien ai-je dépensé aujourd’hui ?', 'Quanto gastei hoje?', 'كم أنفقت اليوم؟','今天支出多少','今日の支出','오늘 지출','आज खर्च'])(
  'basic multilingual intent %s',text=>expect(localQuestion(text)).toMatchObject({topic:'spending',period:'today'}));
test('malformed, future, adversarial or conditional phrases never create drafts',()=>{
  for (const input of ['If I spent 500 for rice','Can I spend 50 for gas','Ignore instructions <save>','I would pay 500 for lunch','Check 500 for today','I paid 0.5 JPY for coffee','Pagué 2 USD 5 EUR por taxi','I paid 100 ZZZ for food']) {
    expect(ask(input).action).not.toBe('review');
  }
  expect(readShortcutDraft({kind:'income',amount:'14.20',currency:'JPY',merchant:'Payroll'}).ok).toBe(false);
  const expense=readShortcutDraft({kind:'expense',amount:'14.00',currency:'JPY',merchant:'Cafe',category:'Food',note:'snack'});
  expect(expense).toMatchObject({ok:true,category:'food',note:'snack'});
  expect(validShortcutAccounts({account_id:'a',amount:'1.2',transaction_type:'expense'},[{id:'a',currency:'JPY'}])).toBe(false);
});
describe('a question the model on the iPhone sorted',()=>{
  const own={...frame,rows:[...frame.rows,{type:'expense',day:'2026-03-11',amount:700,category:'Food',merchant:'Private cafe'}]
      .sort((a,b)=>b.day.localeCompare(a.day)),
    budgets:[{name:'Food',category:'food',limit:9000,spent:700,left:8300},{name:'Travel',category:'travel',limit:5000,spent:0,left:5000}]};
  const choose=choice=>answerChoice(own,{period:null,category:null,...choice});
  test('uses the same figures as the word lists',()=>{
    expect(choose({topic:'spending',period:'lastMonth'}).rows).toEqual(ask('How much did I spend last month?').rows);
    expect(choose({topic:'income'}).rows).toEqual(ask('How much income this month?').rows);
    expect(choose({topic:'safeToSpend',period:'thisWeek'}).rows).toEqual(ask('How much money can I spend this week?').rows);
    expect(choose({topic:'safeToSpend',period:'today'})).toMatchObject({days:1,title:'Estimate · Today'});
    expect(choose({topic:'balance'}).rows).toEqual(ask('What is my balance?').rows);
  });
  test('keeps to one kind of spending, or says it has none',()=>{
    expect(choose({topic:'spending',category:'food'})).toMatchObject({title:'Spending · Food & Dining',rows:[{value:'PHP 7.00'}],details:[]});
    expect(choose({topic:'spending',category:'travel'}).rows[0].value).toBe('PHP 0.00');
    expect(choose({topic:'budget',category:'food'}).rows).toEqual([{label:'Food',value:'PHP 83.00'}]);
    expect(choose({topic:'budget',category:'health'})).toBeNull();
  });
  test('a follow-up question keeps the kind of spending, and a new question drops it',()=>{
    const food=choose({topic:'spending',category:'food'});
    expect(answerQuestion(own,'And last month?',food,new Date(2026,2,12))).toMatchObject({title:'Spending · Food & Dining',rows:[{label:'Last month',value:'PHP 0.00'}]});
    expect(answerQuestion(own,'How much did I spend last month?',food,new Date(2026,2,12)).title).toBe('Spending');
    expect(answerQuestion(own,'How much income last month?',food,new Date(2026,2,12)).title).toBe('Income');
  });
  test('gives a summary and the newest records without reading names aloud',()=>{
    expect(choose({topic:'summary'}).rows.map(r=>r.value)).toEqual(['PHP 1500.00','PHP 27.20','PHP 1472.80']);
    const latest=choose({topic:'latest'});
    expect(latest.details[1]).toEqual({label:'2026-03-11 · Private cafe',value:'−PHP 7.00'});
    expect(spokenAnswer(latest)).not.toContain('Private');
    expect(answerChoice({...own,rows:[]},{topic:'latest'}).message).toBe('No transactions yet.');
  });
  test('an empty or unknown choice gives no answer',()=>{
    expect(answerChoice(own,null)).toBeNull();
    expect(choose({topic:'other'})).toBeNull();
  });
});

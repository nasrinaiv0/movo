import { dayKey } from '../../lib/format';
import { activityDelivery } from './bridge';
import { beginSession, sessionLabels, sessionPacket, sessionTotals, validSession } from './session';

const now=+new Date(2026,6,19,10,30);
const day=dayKey(new Date(now));
const owner='test-owner';
const c={session:{user:{id:owner}},workspaceReady:true,show:true,base:'PHP',workspaceEpoch:1,
  today:day,profileCurrent:()=>true};
const expense=(id,amount)=>({id,amount,day,type:'expense',merchant:'SENSITIVE'});
const row=expense('old',30);
const f={owner,epoch:1,today:day,code:'PHP',rows:[row],goals:[{id:'abc',name:'PRIVATE',saved:6100}],money:n=>'M'+n};
const input={kind:'event',amount:'120.95',minutes:60,live:true,hidden:false,goal:'abc'};
const withRows=(...items)=>({...f,rows:[row,...items]});
const run=(change={},frame=f,at=now)=>beginSession(c,frame,{...input,...change},at);
const active=run();
const allowed=()=>true;

test.each(Object.keys(sessionLabels()))('local %s session never moves money or exposes private fields',kind=>{
  const state=run({kind});
  expect(validSession(state,now)).toBe(true);
  expect(state.expires-now).toBe(3600000);
  const frame={...withRows(expense('paid',1620)),goals:[{...f.goals[0],saved:7720}]};
  expect(sessionTotals(c,frame,state,now)).toEqual({spent:1620,remaining:10475,progress:13});
  const body=sessionPacket(c,frame,state,'pisces',false,now);
  expect(body).toEqual({version:1,id:state.id,kind,sign:'aries',title:sessionLabels()[kind],issued:now,
    expires:now+3600000,hidden:false,remaining:'M10475',spent:'M1620',progress:13});
  expect(JSON.stringify(body)).not.toMatch(/SENSITIVE|test-owner|PRIVATE|"abc"|"paid"|"old"/);
  const hidden=sessionPacket(c,frame,state,'aries',true,now);
  expect(hidden.hidden).toBe(true);
  expect(Object.keys(hidden).sort()).toEqual(['version','id','kind','sign','title','issued','expires','hidden'].sort());
  expect(sessionPacket(c,{...frame,offline:true},state,'aries',false,now)).toEqual(hidden);
  expect(sessionPacket(c,frame,{...state,live:false},'aries',false,now)).toBeNull();
  expect(f.rows).toEqual([row]);
  expect(f.goals[0].saved).toBe(6100);
});
test('never counts prior spending again or treats income and other days as expenses',()=>{
  const update={...f,rows:[expense('old',9180),expense('new',420),{...expense('tag',450),type:'income'},
    {...expense('prior',300),day:'2026-07-18'}]};
  expect(sessionTotals(c,update,active,now).spent).toBe(420);
  expect(sessionTotals(c,withRows(expense('new',12500)),active,now)).toEqual({spent:12500,remaining:-405,progress:100});
  expect(sessionTotals(c,withRows(expense('new',12094)),active,now).progress).toBe(99);
  expect(sessionTotals(c,f,active,now).spent).toBe(0);
  for(const bad of [row,expense(null,500),expense('a',-1),expense('a',1.1)]){
    expect(sessionTotals(c,withRows(bad),active,now)).toBeNull();
    expect(()=>run({},withRows(bad))).toThrow();
  }
});
test('savings use net changes in exactly one goal, with negative change and overfunding',()=>{
  const s=run({kind:'savings'});
  const changed=saved=>({...f,goals:[{id:'abc',saved}]});
  expect(sessionTotals(c,changed(5900),s,now)).toEqual({spent:-200,remaining:12295,progress:0});
  expect(sessionPacket(c,changed(20300),s,'aries',false,now).remaining).toBe('M0');
  expect(sessionTotals(c,{...f,goals:[]},s,now)).toBeNull();
  expect(()=>run({kind:'savings',goal:''})).toThrow();
});
test('stop at local midnight and reject stale, future or invalid data',()=>{
  const late=+new Date(2026,6,19,23,54,59);
  const session=run({minutes:240},f,late);
  expect(session.expires).toBe(+new Date(2026,6,20));
  expect(validSession(session,session.expires-1)).toBe(true);
  for(const at of [session.expires,late-1,NaN,Infinity])expect(validSession(session,at)).toBe(false);
  for(const edit of [{id:'other'},{limit:0},{seen:['a','a']},{live:1},{hidden:0},{issued:NaN},{issued:null},
    {expires:session.expires+1},{kind:'constructor'},{kind:['shopping']}]){
    expect(validSession({...session,...edit},late)).toBe(false);
  }
  for(const bad of [{amount:'1.111'},{amount:'0'},{amount:'-5'},{amount:'1e2'},{kind:'wire'},{minutes:16}])
    expect(()=>run(bad)).toThrow();
});
test('owner, workspace, visibility and currency changes suppress all session output',()=>{
  for(const change of [{show:false},{workspaceReady:false},{workspaceEpoch:2},{base:'USD'},
    {profileCurrent:()=>false},{session:null}]){
    expect(sessionPacket({...c,...change},f,active,'aries',false,now)).toBeNull();
    expect(()=>beginSession({...c,...change},f,input,now)).toThrow();
  }
  expect(sessionTotals({...c,base:'USD'},{...f,code:'USD'},active,now)).toBeNull();
});
test('revoke first, drain in-flight work, never restart on refresh or after dismissal',async()=>{
  const order=[];
  let unblock;
  const plugin={
    beginSession:jest.fn(({packet})=>new Promise(r=>{order.push(JSON.parse(packet).id);unblock=()=>r({active:true});})),
    refreshSession:jest.fn(async()=>({active:false})),
    endSession:jest.fn(async()=>{order.push('end');}),
  };
  const lane=activityDelivery(plugin);
  const pending=lane.begin(()=>({id:'a'}),allowed);
  await Promise.resolve();
  const queued=lane.refresh(()=>({id:'a2'}),allowed);
  const close=lane.end();
  const stale=lane.begin(()=>({id:'wrong'}),()=>false);
  unblock();
  expect(await Promise.all([pending,queued,close,stale])).toEqual([null,null,true,null]);
  expect(order).toEqual(['a','end']);
  expect(plugin.refreshSession).not.toHaveBeenCalled();
  expect(await lane.refresh(()=>({id:'b'}),allowed)).toBe(false);
  expect(plugin.beginSession).toHaveBeenCalledTimes(1);
  expect(await lane.refresh(()=>null,allowed)).toBe(false);
  expect(order).toEqual(['a','end','end']);
});

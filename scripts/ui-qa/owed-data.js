// Isolated transport for local browser acceptance only.
export * from './data';
export const owner='aaaaaaaa-1111-4444-8888-aaaaaaaaaaaa';
const id='11111111-2222-4111-8111-111111111111';
const first={id,user_id:owner,name:'Sample trip',counterparty:'Example',currency:'PHP',created_at:'2026-04-01T12:00:00Z',
  opening_amount:2500,opening_outstanding_amount:2500,outstanding_amount:2500,status:'active',account_id:'cash'};
const entries=[first],events=[],files=new Map();
export const listReceivables=async()=>entries.map(row=>({...row}));
export const createReceivable=async row=>{
  const amount=row.new_lending?0:Number(row.opening_amount);
  const created={...first,...row,id:crypto.randomUUID(),opening_outstanding_amount:amount,outstanding_amount:amount};
  entries.push(created);
  if(row.new_lending)created.initialEvent=await recordReceivableEvent({receivable_id:created.id,event_type:'lent',
    amount:Number(row.opening_amount),currency:row.currency,account_id:row.account_id});
  return created;
};
export const recordReceivableEvent=async input=>{
  const item=entries.find(x=>x.id===input.receivable_id);
  item.outstanding_amount+=Number(input.amount)*(['collected','written_off'].includes(input.event_type)?-1:1);
  const row={...input,id:crypto.randomUUID(),user_id:owner,occurred_at:'2026-04-07T12:00:00Z'};
  events.unshift(row);
  if(item.outstanding_amount===0)item.status='settled';
  return row;
};
const storage={
  upload:async(path,file)=>{
    if(files.has(path))return {error:{statusCode:409}};
    files.set(path,file);
    return {data:{path}};
  },
  list:async(folder,opts)=>({data:[...files.keys()].map(key=>key.slice(folder.length+1))
    .filter(name=>name.startsWith(opts.search)).map(name=>({name}))}),
  download:async path=>({data:files.get(path)}),
  remove:async ([name])=>{files.delete(name);return {data:[{name}]};},
};
export const supabase={
  auth:{getUser:async()=>({data:{user:{id:owner}}})},
  storage:{from:key=>key==='movo-receipts'?storage:null},
  from(table){
    const filters={};
    return {select(){return this;},eq(k,v){filters[k]=v;return this;},order(){return this;},
      single:async()=>({data:table==='financial_receivables'?entries.find(row=>row.id===filters.id&&row.user_id===filters.user_id):null}),
      range:async()=>({data:events.filter(row=>row.receivable_id===filters.receivable_id&&row.user_id===filters.user_id)})};
  },
};
export const supabaseConfigured=false;

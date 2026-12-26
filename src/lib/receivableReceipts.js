import { supabase } from './supabaseClient';
import { fetchAllRows } from './supabasePagination';
import { newRecordId } from './recordId';
import { withTimeout, CLOUD_WRITE_TIMEOUT_MS } from './networkFailure';

// The existing private bucket is protected by owner and subscription policies.
// Only ledger events determine what was sent or received. Never persist a file
// name, merchant, amount, public link or customer description in a storage key.
const bucket = 'movo-receipts';
const uuid = id => typeof id==='string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(id);
const types = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
const events = ['lent','amount_increased','collected'];
const target = id => id==='opening'||uuid(id);
function check(ok,code='unavailable'){ if(!ok)throw Error(code); }
const bounded = promise => withTimeout(promise,CLOUD_WRITE_TIMEOUT_MS);
const root = owner => {check(uuid(owner));return owner+'/owed';};

function decode(owner,name){
  if(typeof name!=='string'||name.length>128)return null;
  const parts=name.split('.');
  const [record,event,id,ext]=parts;
  if(parts.length!==4||!uuid(record)||!target(event)||!uuid(id)||!Object.values(types).includes(ext))return null;
  return {record,event,id,ext,path:root(owner)+'/'+name};
}
function checked(owner,record,file){
  const info=decode(owner,file?.path?.split('/').pop());
  check(info&&info.path===file.path&&info.record===record&&info.event===file.event&&
    info.id===file.id&&info.ext===file.ext);
  return info;
}
function bytes(blob){
  if(blob.arrayBuffer)return blob.arrayBuffer().then(buffer=>new Uint8Array(buffer));
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(new Uint8Array(reader.result));
    reader.onerror=reader.onabort=()=>reject(Error('invalid_receipt'));
    reader.readAsArrayBuffer(blob);
  });
}
export async function validateProof(file){
  check(file&&Object.prototype.hasOwnProperty.call(types,file.type)&&file.size>0&&file.size<=10485760&&
    typeof file.slice==='function','invalid_receipt');
  const h=await bytes(file.slice(0,12));
  const begins=(sequence,index=0)=>sequence.every((byte,i)=>byte===h[index+i]);
  const valid={
    jpg:begins([255,216,255]),png:begins([137,80,78,71,13,10,26,10]),
    webp:begins([82,73,70,70])&&begins([87,69,66,80],8),pdf:begins([37,80,68,70,45]),
  };
  check(valid[types[file.type]],'invalid_receipt');
  return types[file.type];
}
async function verify(owner,active){
  check(uuid(owner)&&active()&&supabase);
  const {data,error}=await bounded(supabase.auth.getUser());
  check(!error&&data?.user?.id===owner&&active());
  return supabase.storage.from(bucket);
}
export async function prepareProof(owner,file,active){
  await validateProof(file);
  await verify(owner,active);
}

export async function listProofs(owner,record,active){
  check(record==null||uuid(record));
  const storage=await verify(owner,active);
  const found=new Map();
  const limit=100;
  for(let offset=0;offset<100000;offset+=limit){
    check(active());
    const {data,error}=await bounded(storage.list(root(owner),{
      limit,offset,sortBy:{column:'name',order:'asc'},...(record?{search:record+'.'}:{}),
    }));
    check(!error&&Array.isArray(data)&&active());
    for(const item of data){
      const parsed=decode(owner,item.name);
      if(!parsed||(record&&record!==parsed.record))continue;
      check(!found.has(parsed.path));
      found.set(parsed.path,parsed);
    }
    if(data.length<limit)return [...found.values()];
  }
  throw Error('unavailable');
}

export async function proofHistory(owner,record,active){
  check(uuid(record));
  const files=await listProofs(owner,record,active);
  check(active());
  const {data:item,error}=await bounded(supabase.from('financial_receivables')
    .select('id,user_id,currency,opening_amount,opening_outstanding_amount,created_at,status')
    .eq('id',record).eq('user_id',owner).single());
  check(active()&&!error&&item?.user_id===owner&&item.id===record&&item.status!=='archived');
  const rows=await bounded(fetchAllRows(()=>{
    check(active());
    return supabase.from('receivable_events')
      .select('id,user_id,receivable_id,event_type,amount,currency,occurred_at,reversed_at')
      .eq('user_id',owner).eq('receivable_id',record).order('occurred_at',{ascending:false})
      .order('id',{ascending:false});
  }));
  check(active());
  const result=[],byEvent=new Map();
  for(const file of files){
    if(!byEvent.has(file.event))byEvent.set(file.event,[]);
    byEvent.get(file.event).push(file);
  }
  const add=(id,sent,amount,day,reversed=false)=>{
    check(target(id)&&Number.isFinite(Number(amount))&&Number(amount)>0&&
      typeof day==='string'&&Number.isFinite(Date.parse(day)));
    result.push({id,sent,amount,day,reversed,files:byEvent.get(id)||[]});
  };
  for(const row of rows){
    check(row.user_id===owner&&row.receivable_id===record&&uuid(row.id));
    if(!events.includes(row.event_type))continue;
    check(row.currency===item.currency);
    add(row.id,row.event_type!=='collected',row.amount,row.occurred_at,!!row.reversed_at);
  }
  // Existing debt has an opening amount. New lending starts at zero and
  // has its own 'lent' event. Never repeat the same advance.
  if(Number(item.opening_outstanding_amount??item.opening_amount)>0)
    add('opening',true,item.opening_outstanding_amount??item.opening_amount,item.created_at);
  return {rows:result,currency:item.currency};
}

export function bindProof(owner,row,event='opening'){
  check(uuid(owner)&&uuid(row?.id)&&row.user_id===owner);
  if(event==='opening'&&!row.initialEvent){
    check(Number(row.opening_outstanding_amount??row.opening_amount)>0);
    return {record:row.id,event:'opening',id:newRecordId()};
  }
  const entry=event==='opening'?row.initialEvent:row;
  check(entry?.user_id===owner&&uuid(entry.id)&&uuid(entry.receivable_id)&&
    events.includes(entry.event_type)&&!entry.reversed_at);
  check(event==='opening'?entry.receivable_id===row.id&&entry.event_type==='lent':
    entry.receivable_id===event.record&&entry.event_type===event.type);
  return {record:entry.receivable_id,event:entry.id,id:newRecordId()};
}
export async function uploadProof(owner,binding,file,active){
  const {record,event,id}=binding;
  check(uuid(record)&&target(event)&&uuid(id));
  const ext=await validateProof(file);
  const storage=await verify(owner,active);
  const path=root(owner)+'/'+[record,event,id,ext].join('.');
  const content=file.slice(0,file.size,file.type);
  const response=await bounded(storage.upload(path,content,{contentType:file.type,cacheControl:'0',upsert:false}));
  check(active());
  if(response.error){
    // A timeout can occur after a successful upload. Retry at the same key
    // and accept a conflict only when the existing bytes exactly match.
    check(String(response.error.statusCode||response.error.status)==='409'||
      response.error.error==='Duplicate'||response.error.code==='Duplicate');
    const saved=await bounded(storage.download(path));
    check(!saved.error&&active()&&saved.data?.size===file.size&&saved.data.type===file.type);
    const [a,b]=await Promise.all([bytes(saved.data),bytes(file)]);
    check(active()&&a.length===b.length&&a.every((v,i)=>v===b[i]));
  }else check(response.data?.path===path);
  return decode(owner,path.slice(root(owner).length+1));
}
export async function readProof(owner,record,file,active){
  const {path,ext}=checked(owner,record,file);
  const storage=await verify(owner,active);
  const result=await bounded(storage.download(path));
  check(active()&&!result.error&&await validateProof(result.data)===ext&&active());
  return result.data;
}
export async function removeProof(owner,record,file,active){
  const {path}=checked(owner,record,file);
  const storage=await verify(owner,active);
  const {data,error}=await bounded(storage.remove([path]));
  check(active()&&!error&&Array.isArray(data)&&data.some(row=>row.name===path));
}

import {supabase} from './supabaseClient';
import {newRecordId} from './recordId';
import {bindProof,proofHistory,listProofs,prepareProof,uploadProof,readProof,removeProof,validateProof} from './receivableReceipts';
import {createFinanceBackup} from './financeBackup';
import {createReceivable} from './obligationsRepository';

jest.mock('./supabaseClient',()=>({supabase:{auth:{getUser:jest.fn()},storage:{from:jest.fn()},from:jest.fn(),rpc:jest.fn()}}));
const owner=newRecordId(),record=newRecordId(),event=newRecordId(),id=newRecordId();
const file=new File(['%PDF-1.7\n%%EOF'],'sample-private-name.pdf',{type:'application/pdf'});
const binding={record,event,id};
const name=[record,event,id,'pdf'].join('.');
const path=owner+'/owed/'+name;
const info={...binding,ext:'pdf',path};
const valid=()=>true;
const profile={data:{user:{id:owner}}};
const receivable={id:record,user_id:owner,status:'active',currency:'PHP',opening_amount:3000,opening_outstanding_amount:3000,
  created_at:'2026-01-02',updated_at:'2026-01-02T10:00:00Z'};
const paid={id:event,user_id:owner,receivable_id:record,currency:'PHP',event_type:'collected',occurred_at:'2026-02-03',amount:1500};
const lent={...paid,event_type:'lent'};
const request={name:'Sample',account_id:newRecordId(),currency:'PHP',opening_amount:3000,new_lending:true};
let api,query;
beforeEach(()=>{
  jest.resetAllMocks();
  supabase.auth.getUser.mockResolvedValue(profile);
  api={upload:jest.fn().mockResolvedValue({data:{path}}),list:jest.fn().mockResolvedValue({data:[{name}]}),
    download:jest.fn().mockResolvedValue({data:file}),remove:jest.fn().mockResolvedValue({data:[{name:path}]})};
  supabase.storage.from.mockReturnValue(api);
  query={select:jest.fn().mockReturnThis(),eq:jest.fn().mockReturnThis(),order:jest.fn().mockReturnThis(),
    insert:jest.fn().mockReturnThis(),update:jest.fn().mockReturnThis(),delete:jest.fn(),
    single:jest.fn().mockResolvedValue({data:receivable}),range:jest.fn().mockResolvedValue({data:[paid]})};
  supabase.from.mockReturnValue(query);
});
test('existing and newly lent amounts have distinct bindings, separate collection events never share a receipt',()=>{
  expect(bindProof(owner,receivable)).toMatchObject({record,event:'opening'});
  expect(bindProof(owner,{...receivable,initialEvent:lent})).toMatchObject({record,event});
  expect(bindProof(owner,paid,{record,type:'collected'})).toMatchObject({record,event});
  for(const bad of [{...paid,receivable_id:newRecordId()},{...paid,user_id:newRecordId()},
    {...paid,reversed_at:'2026-02-04'},lent,{...paid,event_type:'written_off'}])
    expect(()=>bindProof(owner,bad,{record,type:'collected'})).toThrow();
  expect(()=>bindProof(owner,{...receivable,opening_outstanding_amount:0})).toThrow();
});
test('check file signatures, MIME and size before accessing storage',async()=>{
  for(const [type,ext,signature] of [['image/jpeg','jpg',[255,216,255]],['image/png','png',[137,80,78,71,13,10,26,10]],
    ['image/webp','webp',[82,73,70,70,0,0,0,0,87,69,66,80]],['application/pdf','pdf',[37,80,68,70,45]]])
    expect(await validateProof(new File([new Uint8Array(signature)],'proof',{type}))).toBe(ext);
  for(const bad of [new File(['abc'],'a.pdf',{type:'application/pdf'}),new File(['<svg/>'],'x.svg',{type:'image/svg+xml'}),
    new File([],'empty',{type:'image/png'}),{type:'image/png',size:10485761,slice:jest.fn()}])
    await expect(prepareProof(owner,bad,valid)).rejects.toThrow('invalid_receipt');
  expect(supabase.auth.getUser).not.toHaveBeenCalled();
});
test('only opaque names, no overwrite or public URLs. Retry compares bytes after a lost reply',async()=>{
  expect(await uploadProof(owner,binding,file,valid)).toEqual(info);
  expect(supabase.storage.from).toHaveBeenCalledWith('movo-receipts');
  const args=api.upload.mock.calls[0];
  expect(args[0]).toBe(path);
  expect(args[1].name).toBeUndefined();
  expect(args[2]).toEqual({contentType:'application/pdf',cacheControl:'0',upsert:false});
  api.upload.mockResolvedValue({error:{statusCode:409}});
  expect(await uploadProof(owner,binding,file,valid)).toEqual(info);
  api.download.mockResolvedValueOnce({data:new File(['%PDF-1.6\n%%EOF'],'x',{type:'application/pdf'})});
  await expect(uploadProof(owner,binding,file,valid)).rejects.toThrow();
  expect(api.remove).not.toHaveBeenCalled();
});
test('owner mismatch, active session change, directory traversal and cross-record reads fail closed',async()=>{
  supabase.auth.getUser.mockResolvedValueOnce({data:{user:{id:newRecordId()}}});
  await expect(uploadProof(owner,binding,file,valid)).rejects.toThrow();
  let active=true;
  supabase.auth.getUser.mockImplementationOnce(async()=>{active=false;return profile;});
  await expect(uploadProof(owner,binding,file,()=>active)).rejects.toThrow();
  expect(api.upload).not.toHaveBeenCalled();
  for(const bad of ['../'+path,path+'/photo',path.replace(owner,newRecordId()),path.replace(event,newRecordId()),path.replace(record,newRecordId())]){
    await expect(readProof(owner,record,{...info,path:bad},valid)).rejects.toThrow();
    await expect(removeProof(owner,record,{...info,path:bad},valid)).rejects.toThrow();
  }
  expect(api.download).not.toHaveBeenCalled();
  expect(api.remove).not.toHaveBeenCalled();
  expect(await readProof(owner,record,info,valid)).toBe(file);
  await removeProof(owner,record,info,valid);
  expect(api.remove).toHaveBeenCalledWith([path]);
  expect(supabase.from).not.toHaveBeenCalled();
});
test('settled history distinguishes partial payments, exclusions, reversals and new lending',async()=>{
  query.single.mockResolvedValue({data:{...receivable,status:'settled',opening_outstanding_amount:0}});
  query.range.mockResolvedValue({data:[paid,{...paid,id:newRecordId(),reversed_at:'2026-03-01'},
    {...paid,id:newRecordId(),event_type:'written_off'},{...lent,id:newRecordId()}]});
  api.list.mockResolvedValue({data:[{name},{name:'../x'},{name:name.replace(record,newRecordId())}]});
  const data=await proofHistory(owner,record,valid);
  expect(query.eq).toHaveBeenCalledWith('user_id',owner);
  expect(query.eq).toHaveBeenCalledWith('receivable_id',record);
  expect(data.rows.map(row=>[row.sent,row.reversed,row.files.length])).toEqual([[false,false,1],[false,true,0],[true,false,0]]);
  query.range.mockResolvedValue({data:[{...paid,user_id:newRecordId()}]});
  await expect(proofHistory(owner,record,valid)).rejects.toThrow();
});
test('failed pages stay errors, backup includes owner files once and rejects a stale workspace',async()=>{
  const batch=Array.from({length:100},()=>({name:name.replace(id,newRecordId())}));
  api.list.mockResolvedValueOnce({data:batch}).mockResolvedValueOnce({error:{status:500}});
  await expect(listProofs(owner,null,valid)).rejects.toThrow();
  supabase.from.mockImplementation(table=>{
    query.range.mockResolvedValue({data:table==='financial_receivables'?[receivable]:[]});
    return query;
  });
  const context={cloudMode:true,session:profile.data,accountsView:[],prefs:{}};
  const data=await createFinanceBackup(context);
  expect(data.attachments.map(f=>f.path)).toEqual([path]);
  expect(data.missingAttachments).toBe(0);
  await expect(createFinanceBackup({...context,profileCurrent:()=>false})).rejects.toThrow('Workspace changed');
});
test('a new loan exposes the exact initial payment without storing receipt metadata in the ledger',async()=>{
  supabase.rpc.mockResolvedValueOnce({data:lent});
  expect(await createReceivable({...request,receipt_file:'forbidden'},owner)).toEqual({...receivable,initialEvent:lent});
  expect(query.insert.mock.calls[0][0]).not.toHaveProperty('receipt_file');
  expect(supabase.rpc).toHaveBeenCalledWith('record_receivable_event',expect.objectContaining({
    p_event_type:'lent',p_receivable_id:record,p_amount:3000,p_account_id:request.account_id,
  }));
  expect(await createReceivable({...request,new_lending:false},owner)).toEqual(receivable);
  expect(supabase.rpc).toHaveBeenCalledTimes(1);
  expect(query.update).not.toHaveBeenCalled();
});
test('ambiguous posting can only archive the original untouched placeholder',async()=>{
  supabase.rpc.mockRejectedValueOnce(Error('timeout'));
  await expect(createReceivable(request,owner)).rejects.toThrow('timeout');
  expect(query.delete).not.toHaveBeenCalled();
  expect(query.update).toHaveBeenCalledWith({status:'archived'});
  expect(Object.fromEntries(query.eq.mock.calls)).toEqual({
    id:record,user_id:owner,status:'active',opening_outstanding_amount:0,outstanding_amount:0,updated_at:receivable.updated_at,
  });
});
test('no archive without the original timestamp',async()=>{
  query.single.mockResolvedValueOnce({data:{...receivable,updated_at:null}});
  supabase.rpc.mockResolvedValueOnce({error:Error('timeout')});
  await expect(createReceivable(request,owner)).rejects.toThrow('timeout');
  expect(query.update).not.toHaveBeenCalled();
  expect(query.delete).not.toHaveBeenCalled();
});

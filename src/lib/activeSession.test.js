import activeSession from '../../api/_lib/activeSession';
import {scan} from '../../api/receipts/scan';

const user={id:'synthetic-owner'};
const auth={getUser:jest.fn()};
const setHeader=jest.fn();
const db={auth,rpc:jest.fn(()=>({setHeader}))};
const live={owner:user.id,session:'a'.repeat(64),version:null};
const denied={data:null,error:{code:'invalid_session'}};

beforeEach(()=>{
  jest.clearAllMocks();
  db.rpc.mockReturnValue({setHeader});
  auth.getUser.mockResolvedValue({data:{user},error:null});
  setHeader.mockResolvedValue({data:live,error:null});
});

test('an active session requires both verified Auth identity and the same live PostgREST owner',async()=>{
  expect((await activeSession(db,'test-only')).data.user).toEqual(user);
  expect(auth.getUser).toHaveBeenCalledWith('test-only');
  expect(db.rpc).toHaveBeenCalledWith('movo_sync_pulse');
  expect(setHeader).toHaveBeenCalledWith('Authorization','Bearer test-only');
  expect(auth.getUser.mock.invocationCallOrder[0]).toBeLessThan(db.rpc.mock.invocationCallOrder[0]);
});
test('a failed Auth check cannot reach an admin client',async()=>{
  auth.getUser.mockResolvedValue({data:{user},error:{message:'private'}});
  expect(await activeSession(db,'test-only')).toEqual(denied);
  expect(await activeSession(db,'test-only\n')).toEqual(denied);
  expect(db.rpc).not.toHaveBeenCalled();
});
test.each([{data:null},{error:{code:'PT401'},data:live},{data:{...live,owner:'another'}},{data:{owner:user.id}}])(
  'stale or inconsistent session reply fails closed %#',async result=>{
    setHeader.mockResolvedValue(result);
    expect(await activeSession(db,'test-only')).toEqual(denied);
  });
test('outages return no credentials or details',async()=>{
  setHeader.mockRejectedValue(new Error('private'));
  await expect(activeSession(db,'test-only')).rejects.toThrow(/^session_service_unavailable$/);
});
test('revoked bearer cannot scan a receipt or trigger an upstream call',async()=>{
  setHeader.mockResolvedValue({error:{code:'PT401'}});
  const planChecker=jest.fn(),fetchImpl=jest.fn();
  const res={setHeader(){},status(s){this.statusCode=s;return this;},end(){}};
  await scan({method:'POST',headers:{authorization:'Bearer fictional.invalid.test-only'},
    body:{consent:true,imageDataUrl:'data:image/jpeg;base64,'+'A'.repeat(120)}},res,{
    clientFactory:()=>db,planChecker,fetchImpl,
    env:{SUPABASE_URL:'https://example.invalid',SUPABASE_PUBLISHABLE_KEY:'fixture',OPENROUTER_API_KEY:'sk-or-'+'a'.repeat(22)}
  });
  expect(db.rpc).toHaveBeenCalledTimes(1);
  expect(res.statusCode).toBe(401);
  expect(planChecker).not.toHaveBeenCalled();
  expect(fetchImpl).not.toHaveBeenCalled();
});

import {presentStatus} from './StatusNotice';

const create=()=>{
  const node=document.createElement('div');
  node.style.bottom='84px';node.textContent='Transaction saved.';
  node.setAttribute('role','status');
  return node;
};
const flush=async()=>{await Promise.resolve();await Promise.resolve();};

test('the web status becomes visually hidden only after native layout confirms it fits',async()=>{
  const node=create(),bridge={setStatusNotice:jest.fn(async()=>({shown:true}))};
  const dispose=presentStatus(node,bridge);
  expect(node.hasAttribute('data-glass-notice')).toBe(false);
  await flush();
  const request=bridge.setStatusNotice.mock.calls[0][0];
  expect(request).toMatchObject({message:'Transaction saved.',bottom:84});
  expect(node.hasAttribute('data-glass-notice')).toBe(true);
  expect(node.getAttribute('role')).toBe('status');
  dispose();
  expect(bridge.setStatusNotice).toHaveBeenLastCalledWith({id:request.id,hide:true});
  expect(node.hasAttribute('data-glass-notice')).toBe(false);
});
test('older binaries, no room and errors retain the accessible web status',async()=>{
  for(const bridge of [{},{setStatusNotice:async()=>({shown:false})},{setStatusNotice:async()=>{throw Error('unavailable');}}]){
    const node=create(),dispose=presentStatus(node,bridge);
    await flush();expect(node.hasAttribute('data-glass-notice')).toBe(false);
    dispose?.();
  }
});
test('late replies and stale cleanup cannot swallow the following notification',async()=>{
  let release;
  const bridge={setStatusNotice:jest.fn().mockImplementationOnce(()=>new Promise(done=>{release=done;}))
    .mockResolvedValue({shown:false})};
  const node=create(),first=presentStatus(node,bridge);
  first();
  const second=presentStatus(node,bridge);
  release({shown:true});await flush();
  expect(node.hasAttribute('data-glass-notice')).toBe(false);
  second();
  const calls=bridge.setStatusNotice.mock.calls.map(([request])=>request);
  expect(calls[1].id).not.toEqual(calls[3].id);
});

test('sync stays visible for a long upload and disposes on completion or interruption',async()=>{
  jest.useFakeTimers();
  try{
    const node=create(),bridge={setStatusNotice:jest.fn().mockResolvedValue({shown:true})};
    node.innerHTML='<span>Transaction saved.</span><span>Syncing securely…</span>';
    const stop=presentStatus(node,bridge,true);
    await flush();
    const first=bridge.setStatusNotice.mock.calls[0][0];
    expect(first).toMatchObject({progress:true,message:'Transaction saved.\nSyncing securely…'});
    jest.advanceTimersByTime(18000);await flush();
    expect(bridge.setStatusNotice).toHaveBeenCalledTimes(4);
    expect(bridge.setStatusNotice).toHaveBeenLastCalledWith(first);
    stop();
    jest.advanceTimersByTime(18000);
    expect(bridge.setStatusNotice).toHaveBeenCalledTimes(5);
    expect(bridge.setStatusNotice).toHaveBeenLastCalledWith({id:first.id,hide:true});
  }finally{jest.useRealTimers();}
});

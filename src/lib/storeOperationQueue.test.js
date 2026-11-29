import { createStoreOperationQueue, catalogAction } from './storeOperationQueue';
test('serializes native callback lifetime and continues after rejection', async () => {
  const queue = createStoreOperationQueue();
  let finish, started = false;
  const first = queue(() => new Promise(resolve => { finish = resolve; }));
  const second = queue(() => { started = true; return 'second'; });
  await Promise.resolve();
  expect(started).toBe(false);
  finish('first');
  expect(await first).toBe('first');
  expect(await second).toBe('second');
  await expect(queue(() => Promise.reject(new Error('billing failed')))).rejects.toThrow('billing failed');
  expect(await queue(() => 'recovered')).toBe('recovered');
});
test.each([
  [{native:false,loading:false,hasProduct:false},'web'],
  [{native:true,loading:true,hasProduct:true},'loading'],
  [{native:true,loading:false,hasProduct:false},'retry'],
  [{native:true,loading:false,hasProduct:true},'purchase'],
])('catalog action is fail-closed and recoverable: %p', (input, expected) => {
  expect(catalogAction(input)).toBe(expected);
});

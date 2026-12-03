// Android native-purchases 8.9.6 owns one BillingClient. A new operation closes
// the previous connection, even if its asynchronous callback has not returned.
// Hold the queue until the real native promise settles; a UI timeout is not cancellation.
export function createStoreOperationQueue() {
  let tail = Promise.resolve();
  return operation => {
    const result = tail.then(operation);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
}

// A missing quote is recoverable, not an authorization to buy from cached prices.
export function catalogAction({ native, loading, hasProduct }) {
  if (!native) return 'web';
  if (loading) return 'loading';
  return hasProduct ? 'purchase' : 'retry';
}

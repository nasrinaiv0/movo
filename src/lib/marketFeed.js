// A disabled feed invalidates all its quotes and charts. Only the current
// request for a key may publish data or clear that key's pending request.
export function createMarketFeed(api, provider, ttl) {
  const cache = new Map();
  const pending = new Map();
  const listeners = new Set();
  let disabled = false;
  const disabledCode = provider + '_provider_not_configured';

  function clear() {
    cache.clear();
    pending.clear();
  }

  function onDisabled(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function request(params, options = {}) {
    const key = new URLSearchParams(params).toString();
    const cached = cache.get(key);
    if (pending.has(key)) return pending.get(key);
    if (!options.force && cached && Date.now() - cached.at < ttl) {
      return { ...cached.value, cached: true };
    }
    const task = fetch(api + '?' + key, { signal: options.signal })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          const code = data?.error || provider + '_request_failed';
          throw Object.assign(new Error(data?.message || code), { code });
        }
        if (pending.get(key) !== task) throw new Error('superseded');
        disabled = false;
        const value = { ...data, cached: false };
        cache.set(key, { value, at: Date.now() });
        return value;
      })
      .catch(error => {
        if (pending.get(key) !== task) {
          throw Object.assign(new Error(disabledCode), { code: disabledCode });
        }
        if (error.code === disabledCode) {
          disabled = true;
          clear();
          for (const listener of listeners) listener();
          throw error;
        }
        if (cached && error.name !== 'AbortError') return { ...cached.value, cached: true, stale: true };
        throw error;
      })
      .finally(() => {
        if (pending.get(key) === task) pending.delete(key);
      });
    pending.set(key, task);
    return task;
  }

  /** The last answer said the feed is switched off, so a screen can open in the right state. */
  const isDisabled = () => disabled;

  return { request, clear, onDisabled, isDisabled };
}

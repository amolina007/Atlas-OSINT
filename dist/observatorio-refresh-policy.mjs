// Automatic refresh is bounded by view visibility and elapsed time.
// Manual actions call the underlying operation directly.
export function createVisibleRefresh({active, refresh, interval, now=Date.now}) {
  let lastAttempt = -Infinity, pending = null;
  return function tick() {
    if (!active()) return;
    if (pending) return pending;
    if (now() - lastAttempt < interval) return;
    lastAttempt = now();
    pending = Promise.resolve().then(refresh).finally(() => { pending = null; });
    return pending;
  };
}

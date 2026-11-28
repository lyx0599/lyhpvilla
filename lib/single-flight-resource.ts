/** Share identical concurrent loads; retain successful resources through the caller's cache. */
export function singleFlightResource<T>(pending: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing;
  const promise = Promise.resolve().then(load).finally(() => {
    if (pending.get(key) === promise) pending.delete(key);
  });
  pending.set(key, promise);
  return promise;
}

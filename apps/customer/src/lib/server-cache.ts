/**
 * Bộ nhớ đệm ngắn hạn (In-Memory TTL + In-Flight Deduplication) cho Server Components.
 * Giúp chuyển trang qua lại giữa Trang chủ / Cẩm nang / Danh mục đạt <100ms
 * cả ở local dev lẫn Production, đồng thời xóa sạch ngay khi Admin gọi /api/revalidate.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 30_000;

export async function withServerCache<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = DEFAULT_TTL_MS
): Promise<T> {
  const now = Date.now();
  const cached = store.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const pending = inFlight.get(key) as Promise<T> | undefined;
  if (pending) {
    return pending;
  }

  const task = loader()
    .then((value) => {
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, task);
  return task;
}

export function clearServerReadCache(): void {
  store.clear();
}

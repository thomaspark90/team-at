// 가든 메뉴 배지 건수(판매가 미책정·레시피 미설정) 클라이언트 공유 캐시 — /api/garden-nav-counts.
// 가든 안에서 화면을 옮길 때마다 다시 부르던 것을 30초 동안은 받아 둔 값으로 쓴다(lib/access/tab-access-client 와 같은 방식).
// 다른 사람이 바꾼 건은 최대 30초 늦게 보인다. 내가 저장한 직후에는 invalidateNavCounts() 로 바로 다시 센다.

export type NavCounts = { unpriced: number; unset: number };

const TTL_MS = 30_000;
export const NAV_COUNTS_CHANGED_EVENT = 'garden-nav-counts-changed';

let cached: { at: number; promise: Promise<NavCounts> } | null = null;

export function fetchNavCounts(): Promise<NavCounts> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.promise;
  const promise = fetch('/api/garden-nav-counts', { cache: 'no-store' })
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    })
    .then((j: { unpriced?: number | null; unset?: number | null }) => ({ unpriced: j?.unpriced ?? 0, unset: j?.unset ?? 0 }))
    .catch(() => {
      cached = null; // 실패는 캐시하지 않는다 — 다음 호출이 다시 시도
      return { unpriced: 0, unset: 0 };
    });
  cached = { at: Date.now(), promise };
  return promise;
}

/** 발주·판매가·레시피를 바꾼 직후 — 받아 둔 값을 버리고 메뉴 배지가 바로 다시 세게 한다 */
export function invalidateNavCounts(): void {
  cached = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NAV_COUNTS_CHANGED_EVENT));
}

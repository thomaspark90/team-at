import { NO_PENDING, type PeoplePending } from '@/lib/schedule/people';

// 인사 메뉴 · 탭이 함께 쓰는 처리할 신청 수 — 30초 공유 캐시(lib/garden/nav-counts-client 와 같은 방식).
// 승인 · 거절 · 접수 직후에는 invalidatePending() 으로 바로 다시 센다.
const TTL_MS = 30_000;
export const PENDING_CHANGED_EVENT = 'garden-people-pending-changed';

let cached: { at: number; promise: Promise<PeoplePending | null> } | null = null;

/** null = 확인하지 못함(권한 없음 · 통신 실패) */
export function fetchPending(): Promise<PeoplePending | null> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.promise;
  const promise = fetch('/api/garden-schedule/pending', { cache: 'no-store' })
    .then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      return { ...NO_PENDING, ...((await r.json()) as Partial<PeoplePending>) };
    })
    .catch(() => {
      cached = null; // 실패는 캐시하지 않는다
      return null;
    });
  cached = { at: Date.now(), promise };
  return promise;
}

export function invalidatePending(): void {
  cached = null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PENDING_CHANGED_EVENT));
}

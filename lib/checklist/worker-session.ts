import type { StoreId } from '@/lib/types';

// 공용 기기(매장 태블릿)의 '지금 체크하는 사람' — 지점마다 한 명, 마지막으로 체크한 뒤 5분이 지나면 다시 묻는다(2026-12-16 대표 지시).
// 앞사람 이름으로 남의 체크가 남지 않게 하려는 것. 이 기기에만 날짜와 함께 기억하고, 날이 바뀌어도 다시 고른다. 화면을 모르는 순수 모듈.

export const WORKER_IDLE_MIN = 5;
const IDLE_MS = WORKER_IDLE_MIN * 60_000;

/** id = 고른 근무자, at = 마지막으로 고르거나 체크한 시각(ms) */
export type Picks = Partial<Record<StoreId, { id: number; at: number }>>;

/** 5분이 지난 사람을 뺀다. 뺄 사람이 없으면 같은 객체를 돌려준다 */
export function dropIdle(picks: Picks, now: number): Picks {
  const live = Object.entries(picks).filter(([, p]) => now - p.at < IDLE_MS);
  return live.length === Object.keys(picks).length ? picks : (Object.fromEntries(live) as Picks);
}

/** 다음으로 다시 물을 때까지 남은 ms. 고른 사람이 없으면 null */
export function msUntilIdle(picks: Picks, now: number): number | null {
  const ends = Object.values(picks).map((p) => p.at + IDLE_MS - now);
  return ends.length ? Math.max(0, Math.min(...ends)) : null;
}

export const savePicks = (picks: Picks, today: string): string => JSON.stringify({ date: today, picks });

/** 저장해 둔 값 읽기 — 다른 날 · 5분 지남 · 예전 형식이면 다시 고른다 */
export function readPicks(raw: string | null, today: string, now: number): Picks {
  try {
    const v = JSON.parse(raw ?? 'null');
    if (v?.date !== today || !v.picks || typeof v.picks !== 'object') return {};
    const ok = Object.entries(v.picks as Picks).filter(([, p]) => Number.isInteger(p?.id) && Number.isFinite(p?.at));
    return dropIdle(Object.fromEntries(ok) as Picks, now);
  } catch {
    return {};
  }
}

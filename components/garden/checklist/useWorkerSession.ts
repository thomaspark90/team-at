'use client';

import { useCallback, useEffect, useState } from 'react';
import { dropIdle, msUntilIdle, readPicks, savePicks, type Picks } from '@/lib/checklist/worker-session';
import type { StoreId } from '@/lib/types';

// 공용 기기의 '지금 체크하는 사람' 상태 — 고르기 · 체크할 때마다 시간 늘리기 · 5분 지나면 비우기(lib/checklist/worker-session).

const KEY = 'ta.checklist.worker';

export function useWorkerSession(today: string | undefined) {
  const [picks, setPicks] = useState<Picks>({});

  const change = useCallback(
    (update: (cur: Picks) => Picks) =>
      setPicks((cur) => {
        const next = update(cur);
        if (next === cur || !today) return cur;
        try {
          localStorage.setItem(KEY, savePicks(next, today));
        } catch {
          // 저장이 막힌 브라우저 — 새로고침하면 다시 고른다
        }
        return next;
      }),
    [today],
  );

  useEffect(() => {
    if (!today) return;
    try {
      setPicks(readPicks(localStorage.getItem(KEY), today, Date.now()));
    } catch {
      setPicks({});
    }
  }, [today]);

  // 5분이 되면 비운다. 화면이 꺼져 있던 동안은 타이머가 멈추므로 다시 켜질 때도 본다
  useEffect(() => {
    const check = () => change((cur) => dropIdle(cur, Date.now()));
    const left = msUntilIdle(picks, Date.now());
    const timer = left == null ? undefined : setTimeout(check, left);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [picks, change]);

  return {
    workerOf: (store: StoreId): number | undefined => picks[store]?.id,
    pick: (store: StoreId, id: number | null) =>
      change((cur) => {
        const next = { ...cur };
        if (id == null) delete next[store];
        else next[store] = { id, at: Date.now() };
        return next;
      }),
    /** 체크했다 — 5분을 다시 센다 */
    touch: (store: StoreId) => change((cur) => (cur[store] ? { ...cur, [store]: { ...cur[store]!, at: Date.now() } } : cur)),
    /** 누르는 순간 이미 5분이 지났는가(타이머가 늦을 때) — 지났으면 비운다 */
    expired: (store: StoreId): boolean => {
      const p = picks[store];
      if (!p || dropIdle({ [store]: p }, Date.now())[store]) return false;
      change((cur) => dropIdle(cur, Date.now()));
      return true;
    },
  };
}

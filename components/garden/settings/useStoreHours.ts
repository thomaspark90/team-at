'use client';

import { useCallback, useEffect, useState } from 'react';
import type { DayHours } from '@/lib/checklist/hours';
import { STORES, type StoreId } from '@/lib/types';

// 가든 설정의 운영시간(2026-12-15) — 두 지점을 한 번에 읽어 맨 위 요약과 운영시간 묶음이 함께 쓴다.
// 체크리스트를 쓰지 않는 계정은 API 가 막으므로(403) 묶음째 숨긴다.

export interface StoreHoursState {
  hours: (DayHours | null)[];
  deadlines: (string | null)[];
  canEdit: boolean;
}
export type HoursByStore = Partial<Record<StoreId, StoreHoursState>>;

export function useStoreHours() {
  const [data, setData] = useState<HoursByStore | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all(
      STORES.map((s) =>
        fetch(`/api/garden-checklist/hours?store=${s.id}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => [s.id, j && Array.isArray(j.hours) ? { hours: j.hours, deadlines: j.deadlines ?? [], canEdit: !!j.canEdit } : null] as const)
          .catch(() => [s.id, null] as const),
      ),
    ).then((rows) => setData(Object.fromEntries(rows.filter(([, v]) => v)) as HoursByStore));
  }, []);

  const save = useCallback(async (store: StoreId, weekdays: number[], h: DayHours): Promise<boolean> => {
    const r = await fetch('/api/garden-checklist/hours', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ store, weekdays, ...h }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j) {
      setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
      return false;
    }
    setError(null);
    setData((cur) => ({ ...cur, [store]: { hours: j.hours, deadlines: j.deadlines ?? [], canEdit: !!j.canEdit } }));
    return true;
  }, []);

  return { data, error, save };
}

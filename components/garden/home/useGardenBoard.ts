'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BoardCard, GrinderUpkeepRow } from '@/lib/garden/board';

// 가든 홈이 쓰는 보드 데이터 — /api/garden-board 한 번으로 카드 · 그라인더 기록 · 권한을 받는다.
// 세부 화면(레시피 설정 등)에 다녀오면 홈이 따라오도록 탭 복귀 시 다시 부른다.
export type GardenBoardData = { cards: BoardCard[]; grinder: GrinderUpkeepRow[]; canNametag: boolean };

export function useGardenBoard(): { data: GardenBoardData | null; reload: () => void } {
  const [data, setData] = useState<GardenBoardData | null>(null);

  const reload = useCallback(() => {
    fetch('/api/garden-board?scope=garden', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: { cards?: BoardCard[]; grinder?: GrinderUpkeepRow[]; canNametag?: boolean }) =>
        setData({
          cards: Array.isArray(j.cards) ? j.cards : [],
          grinder: Array.isArray(j.grinder) ? j.grinder : [],
          canNametag: j.canNametag === true,
        }),
      )
      .catch(() => setData({ cards: [], grinder: [], canNametag: false }));
  }, []);

  useEffect(() => {
    reload();
    const onVisible = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  return { data, reload };
}

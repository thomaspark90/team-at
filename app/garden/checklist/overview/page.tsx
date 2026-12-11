'use client';

import { useState } from 'react';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistOverview from '@/components/garden/checklist/ChecklistOverview';
import SegmentControl from '@/components/nav/SegmentControl';
import { STORES, type StoreId } from '@/lib/types';

// 체크리스트 현황 — 날짜별 완수율(주 · 월)과 그날 항목. 읽기 전용, 체크리스트 탭이 있으면 누구나 본다.
export default function GardenChecklistOverviewPage() {
  const [store, setStore] = useState<StoreId>('pangyo');
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 현황"
      // 지점 버튼은 제목과 같은 높이, 오른쪽 위(2026-12-11 대표 지시)
      actions={<SegmentControl ariaLabel="지점" items={STORES.map((s) => ({ id: s.id, label: s.short }))} value={store} onSelect={(id) => setStore(id as StoreId)} />}
    >
      <ChecklistOverview store={store} />
    </PageShell>
  );
}

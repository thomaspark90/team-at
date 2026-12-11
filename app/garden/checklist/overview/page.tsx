'use client';

import { useState } from 'react';
import PageShell from '@/components/PageShell';
import CloseLink from '@/components/nav/CloseLink';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistOverview from '@/components/garden/checklist/ChecklistOverview';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { STORES, type StoreId } from '@/lib/types';

// 체크리스트 현황 — 날짜별 완수율(주 · 월)과 그날 항목. 읽기 전용, 체크리스트 탭이 있으면 누구나 본다.
export default function GardenChecklistOverviewPage() {
  const [store, setStore] = useState<StoreId>('pangyo');
  return (
    <PageShell
      nav={<GardenNav />}
      width="medium"
      title="체크리스트 현황"
      // 지점 버튼은 제목과 같은 높이, 오른쪽 위(2026-12-11 대표 지시)
      // 제목 · 지점 탭 · × 가 휴대폰 한 줄에 들어가야 해서 × 를 actions 안에 둔다(close 를 쓰면 탭이 아래로 밀린다)
      actions={
        <>
          <UnderlineTabs<StoreId> ariaLabel="지점" items={STORES.map((s) => ({ id: s.id, label: s.short }))} value={store} onSelect={setStore} />
          <CloseLink href="/garden/checklist" label="체크리스트로 돌아가기" />
        </>
      }
    >
      <ChecklistOverview store={store} />
    </PageShell>
  );
}

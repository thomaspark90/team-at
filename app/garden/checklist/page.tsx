'use client';

import { useState } from 'react';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistBoard from '@/components/garden/checklist/ChecklistBoard';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { STORES, type StoreId } from '@/lib/types';

// 오픈·마감 체크리스트 — 근무표로 그날의 담당을 정해 자기 휴대폰에서 체크한다. 운영진은 전체 현황과 항목을 관리한다.
// 짜임은 현황 페이지와 같다(2026-12-11): 제목 줄 오른쪽에 지점 탭(볼 수 있는 지점이 둘 이상일 때만), 아래에 조 탭 · 요약 · 한 장.
export default function GardenChecklistPage() {
  const [store, setStore] = useState<StoreId>('pangyo');
  const [stores, setStores] = useState<StoreId[]>([]);
  return (
    <PageShell
      nav={<GardenNav />}
      width="medium"
      title="체크리스트"
      actions={
        stores.length > 1 ? (
          <UnderlineTabs<StoreId> ariaLabel="지점" items={STORES.filter((s) => stores.includes(s.id)).map((s) => ({ id: s.id, label: s.short }))} value={stores.includes(store) ? store : stores[0]} onSelect={setStore} />
        ) : undefined
      }
    >
      <ChecklistBoard store={store} onStores={setStores} />
    </PageShell>
  );
}

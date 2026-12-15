'use client';

import { useCallback, useState } from 'react';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistBoard from '@/components/garden/checklist/ChecklistBoard';
import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import type { StoreId } from '@/lib/types';

// 오픈·마감 체크리스트 — 그날의 업무를 자기 휴대폰에서 체크한다. 운영진은 전체 현황과 업무를 관리한다.
// 머리는 설정 · 현황 화면과 같다(2026-12-12): 제목 오른쪽에 작은 지점 드롭다운(볼 수 있는 지점이 둘 이상일 때만), 아래에 머리 카드 · 날짜 · 한 장.
export default function GardenChecklistPage() {
  const [picked, setPicked] = useState<StoreId | undefined>(undefined); // 직접 고르기 전에는 내 지점(보드가 알려 준다)
  const [stores, setStores] = useState<StoreId[]>([]);
  const [mine, setMine] = useState<StoreId | null>(null);
  const store = picked && stores.includes(picked) ? picked : (mine ?? stores[0] ?? 'pangyo');
  const onStores = useCallback((list: StoreId[], my: StoreId | null) => (setStores(list), setMine(my)), []);
  return (
    <PageShell nav={<GardenNav />} width="medium" title="체크리스트" actions={<StoreDropdown value={store} onChange={setPicked} stores={stores} />}>
      <ChecklistBoard store={picked} onStores={onStores} />
    </PageShell>
  );
}

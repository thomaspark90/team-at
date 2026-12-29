'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistOverview from '@/components/garden/checklist/ChecklistOverview';
import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import { useInitialStore } from '@/lib/garden/home-store-client';

// 체크리스트 현황 — 날짜별 완수율(주 · 월)과 그날 업무. 읽기 전용, 체크리스트 탭이 있으면 누구나 본다.
// 머리는 설정 화면과 같은 짜임(2026-12-11): 제목 오른쪽에 지점 드롭다운과 ×.
export default function GardenChecklistOverviewPage() {
  const { store, setStore, ready } = useInitialStore('pangyo');
  return (
    <PageShell
      nav={<GardenNav />}
      width="medium"
      title="체크리스트 현황"
      close={{ href: '/garden/checklist', label: '체크리스트로 돌아가기', plain: true }}
      actions={<StoreDropdown value={store} onChange={setStore} />}
    >
      {ready && <ChecklistOverview store={store} />}
    </PageShell>
  );
}

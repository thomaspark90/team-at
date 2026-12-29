'use client';

import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import PeopleShell from '@/components/garden/people/PeopleShell';
import DailyReview from '@/components/garden/schedule/DailyReview';
import { useInitialStore } from '@/lib/garden/home-store-client';

// 스케줄 › 근무 정리 — 그날 추가근무 승인 · 줄어든 근무 표기 · 대신 기록(운영진 전용, API 가 강제).
// 지점은 근무표처럼 제목 오른쪽 드롭다운(2026-12-29 대표 선택).
export default function GardenScheduleDailyPage() {
  const { store, setStore, ready } = useInitialStore('yangjae');
  return (
    <PeopleShell actions={<StoreDropdown value={store} onChange={setStore} />}>
      <DailyReview store={store} ready={ready} />
    </PeopleShell>
  );
}

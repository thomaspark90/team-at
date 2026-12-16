'use client';

import { useState } from 'react';
import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import PeopleShell from '@/components/garden/people/PeopleShell';
import ScheduleBoard from '@/components/garden/schedule/ScheduleBoard';
import type { StoreId } from '@/lib/types';

// 인사 › 근무표 — 운영진이 주간 계획을 작성·배포하고 실제 근무를 고친다. 직원은 배포된 계획을 본다.
export default function GardenSchedulePage() {
  const [store, setStore] = useState<StoreId>('yangjae');
  return (
    <PeopleShell actions={<StoreDropdown value={store} onChange={setStore} />}>
      <ScheduleBoard store={store} />
    </PeopleShell>
  );
}

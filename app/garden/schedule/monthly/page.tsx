'use client';

import PeopleShell from '@/components/garden/people/PeopleShell';
import MonthlyReport from '@/components/garden/schedule/MonthlyReport';

// 스케줄 › 근무시간 — 월 근무시간 집계 · 예상 인건비(운영진 전용, API 가 강제). 급여 담당이 시트에 다시 옮기지 않도록.
export default function GardenScheduleMonthlyPage() {
  return (
    <PeopleShell>
      <MonthlyReport />
    </PeopleShell>
  );
}

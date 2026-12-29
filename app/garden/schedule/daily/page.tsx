'use client';

import PeopleShell from '@/components/garden/people/PeopleShell';
import DailyReview from '@/components/garden/schedule/DailyReview';

// 스케줄 › 근무 정리 — 그날 추가근무 승인 · 줄어든 근무 표기 · 대신 기록(운영진 전용, API 가 강제).
export default function GardenScheduleDailyPage() {
  return (
    <PeopleShell>
      <DailyReview />
    </PeopleShell>
  );
}

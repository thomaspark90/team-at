'use client';

import PeopleShell from '@/components/garden/people/PeopleShell';
import LeaveView from '@/components/garden/people/LeaveView';

// 스케줄 › 연차 — 신청 승인 · 연차·휴무 기록 · 잔여(운영진 전용, API 가 강제).
export default function GardenScheduleLeavePage() {
  return (
    <PeopleShell>
      <LeaveView />
    </PeopleShell>
  );
}

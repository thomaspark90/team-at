'use client';

import PeopleShell from '@/components/garden/people/PeopleShell';
import StaffManager from '@/components/garden/schedule/StaffManager';

// 스케줄 › 직원 명부 — 재직·이름의 정본. 스케줄·교육·발주·추출 평가가 이 명부를 읽는다(운영진 전용, API 가 강제).
// 2026-11-26 통합: 업무 지정 · 권한 묶음과 계정 도구도 이 화면에 있다(권한 · 계정 도구는 관리자에게만 보인다). /settings 는 여기로 넘어온다.
export default function GardenScheduleStaffPage() {
  return (
    <PeopleShell>
      <StaffManager />
    </PeopleShell>
  );
}

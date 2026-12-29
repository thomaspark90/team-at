'use client';

import { useEffect, useState } from 'react';
import TodoList from '@/components/TodoList';
import { type RecipientRow } from '@/components/NotifyRecipients';
import GardenOptionsManager from '@/components/garden/GardenOptionsManager';
import SettingsSummary, { type SectionLink } from './settings/SettingsSummary';
import StoreHoursSection from './settings/StoreHoursSection';
import NotificationSection from './settings/NotificationSection';
import RequestSection from './settings/RequestSection';
import { useStoreHours } from './settings/useStoreHours';

// 가든 설정 — 화면 짜임(DESIGN_SYSTEM v2 §5, 2026-12-15 정리):
//   맨 위 요약 면 하나(오늘 두 지점 영업 · 체크 기한 + 묶음 바로 가기) → 괘선 묶음: 운영시간 · 알림 · 요청 · 발주 명단 · 투두.
// 묶음마다 모듈(components/garden/settings/*). 사람에게 거는 지정은 스케줄 › 직원 명부의 「업무 지정」(2026-11-26).

export default function GardenSettings() {
  // 알림 수신자는 admin 전용 — 403이면 해당 부분을 숨긴다
  const [recipients, setRecipients] = useState<RecipientRow[] | null>(null);
  const hours = useStoreHours();

  useEffect(() => {
    fetch('/api/notify/recipients', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setRecipients(j?.recipients ?? null))
      .catch(() => setRecipients(null));
  }, []);

  const hasHours = !!hours.data && Object.keys(hours.data).length > 0;
  const sections: SectionLink[] = [
    ...(hasHours ? [{ id: 'hours', label: '운영시간' }] : []),
    { id: 'notify', label: '알림' },
    { id: 'request', label: '요청' },
    { id: 'options', label: '발주 명단' },
    { id: 'todo', label: '투두' },
  ];

  return (
    <div className="space-y-14">
      <SettingsSummary hours={hours.data} sections={sections} />
      <StoreHoursSection state={hours} />
      <NotificationSection recipients={recipients} />
      <RequestSection />
      {/* 필터 원두 발주의 스탭이름 · 로스팅사 드롭다운 명단 — 자체 제목을 가진 공용 모듈이라 괘선만 씌운다 */}
      <div id="options" className="ta-panel scroll-mt-28 empty:hidden">
        <GardenOptionsManager />
      </div>
      {/* 투두는 공용 컴포넌트(components/TodoList) — 스탭밀 설정과 공유 */}
      <div id="todo" className="ta-panel scroll-mt-28">
        <TodoList api="/api/garden-todos" title="필터커피 투두리스트" desc="측정 · 검증 · 레시피 등 필터커피 할 일을 팀이 함께 봅니다." placeholder="할 일 추가 (예: 판교 6·8·10 측정 결과 업로드)" />
      </div>
    </div>
  );
}

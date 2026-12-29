'use client';

import { useEffect, useState } from 'react';
import LeaveExpiryNotice from '@/components/garden/schedule/LeaveExpiryNotice';
import LeavePanel from '@/components/garden/schedule/LeavePanel';
import { kstToday } from '@/lib/teaching/kst';
import type { Staff } from '@/lib/schedule/types';

// 연차 화면 — 근무표 맨 아래 접혀 있던 「연차·휴무」를 꺼냈다(2026-12-16). 신청 승인 · 기록 · 잔여를 전 지점 한 번에 본다.
export default function LeaveView() {
  const [staff, setStaff] = useState<Staff[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/garden-schedule/staff', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => (j.error ? setError(j.error) : setStaff(j.staff)))
      .catch(() => setError('불러오지 못했습니다.'));
  }, []);
  if (error) return <p className="m-0 text-body ta-tone-bad">{error}</p>;
  if (!staff) return <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>;
  return (
    <div className="space-y-6">
      <LeaveExpiryNotice staff={staff} today={kstToday()} />
      <section className="ta-panel">
        <LeavePanel staff={staff} />
      </section>
    </div>
  );
}

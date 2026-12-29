'use client';

import Link from 'next/link';
import { usePending } from '@/components/garden/people/usePending';

// 홈 「업무」의 근무 정리 줄(2026-12-29 대표 지시) — 근무자가 남긴 추가근무가 확인을 기다릴 때 운영진 · 대표에게만 뜬다.
/** 홈 「업무」 숫자에 더할 줄 수 — 근무 정리 줄이 뜨면 1. 줄이 떠 있는데 「업무 0」 · 「내 차례인 일은 없어요」가 함께 나오지 않게 */
export function useDailyReviewCount(enabled = true): number {
  const pending = usePending(enabled);
  return pending?.editor && pending.adjusts > 0 ? 1 : 0;
}

export default function DailyReviewTask({ enabled = true }: { enabled?: boolean }) {
  const pending = usePending(enabled);
  if (!pending?.editor || pending.adjusts <= 0) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px 14px', padding: '16px 0', flexWrap: 'wrap' }}>
      <span className="min-w-0" style={{ flex: '1 1 220px' }}>
        <span className="text-body text-foreground" style={{ display: 'block' }}>근무 정리</span>
        <span className="text-caption text-muted-foreground" style={{ display: 'block', marginTop: 2 }}>추가근무 확인 대기 {pending.adjusts}건 · 승인하면 그날 실제 근무에 반영돼요</span>
      </span>
      <Link href="/garden/schedule/daily" className="fc-txt on text-body">확인하기</Link>
    </div>
  );
}

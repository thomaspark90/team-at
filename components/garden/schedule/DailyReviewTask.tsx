'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { usePending } from '@/components/garden/people/usePending';
import type { Adjustment } from '@/lib/schedule/adjust';
import { invalidatePending } from '@/lib/schedule/pending-client';
import type { Segment } from '@/lib/schedule/types';
import { fmtMd } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';
import PendingAdjust from './PendingAdjust';

// 홈 「업무」의 추가근무 확인(2026-12-29 대표 지시) — 근무자가 남긴 추가근무가 확인을 기다릴 때 운영진 · 대표에게만 뜬다.
// 운영진은 마감 체크리스트를 거의 하지 않으므로(마감 조 스탭이 한다) 근무 정리 화면으로 넘어가지 않고 여기서 바로 승인 · 반려한다(같은 날 대표 지시).
// 줄어든 근무 표기 · 대신 기록 · 정리 끝은 「근무 정리」 화면에서.
type Item = Adjustment & { name: string; base: Segment | null };

/** 홈 「업무」 숫자에 더할 줄 수 — 확인을 기다리는 추가근무 건수. 줄이 떠 있는데 「업무 0」 · 「내 차례인 일은 없어요」가 함께 나오지 않게 */
export function useDailyReviewCount(enabled = true): number {
  const pending = usePending(enabled);
  return pending?.editor && pending.adjusts > 0 ? pending.adjusts : 0;
}

export default function DailyReviewTask({ enabled = true }: { enabled?: boolean }) {
  const pending = usePending(enabled);
  const show = !!pending?.editor && pending.adjusts > 0;
  const count = pending?.adjusts ?? 0;
  const [items, setItems] = useState<Item[] | null>(null);
  const load = useCallback(() => {
    fetch('/api/garden-schedule/adjustments?pending=1', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setItems(j?.items ?? []))
      .catch(() => setItems([]));
  }, []);
  useEffect(() => {
    if (show) load();
  }, [show, count, load]);
  if (!show) return null;
  return (
    <div style={{ padding: '16px 0' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
        <span className="text-body text-foreground">추가근무 확인 <span className="tabular text-muted-foreground">{count}</span></span>
        <Link href="/garden/schedule/daily" className="fc-txt text-body" style={{ marginLeft: 'auto' }}>근무 정리 ›</Link>
      </div>
      {(items ?? []).map((i) => (
        <div key={i.id} className="border-t border-border" style={{ marginTop: 12, paddingTop: 12 }}>
          <PendingAdjust
            item={i}
            base={i.base}
            title={<><span className="font-medium">{i.name}</span><span className="tabular text-muted-foreground"> · {fmtMd(i.date)}{STORES.length > 1 ? ` · ${STORES.find((s) => s.id === i.store)?.short ?? i.store}` : ''}</span></>}
            onDone={() => { invalidatePending(); load(); }}
          />
        </div>
      ))}
    </div>
  );
}

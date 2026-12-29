'use client';

import { useState, type ReactNode } from 'react';
import { ADJUST_LABEL, adjustedShift, daysLate, fmtDuration, lateLabel, type Adjustment } from '@/lib/schedule/adjust';
import { fmtClockSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { sendAdjust } from './AdjustFields';

// 확인 대기 중인 추가근무 한 건 — 한 줄: 왼쪽에 누구 · 무엇(작은 글씨), 오른쪽에 「반려 · 승인」(2026-12-29 대표 선택 C안).
// 근무 정리 화면(DailyReview)과 홈 「업무」(DailyReviewTask)가 함께 쓴다.
const kstYmd = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const itemText = (i: Adjustment) => (i.kind === 'off' ? ADJUST_LABEL.off : `${ADJUST_LABEL[i.kind]} ${fmtDuration(i.minutes)}`);

/** 확인 대기 한 건 — 승인 · 반려(사유) */
export default function PendingAdjust({ item, base, title, onDone }: { item: Adjustment; base: Segment | null; title: ReactNode; onDone: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (action: 'approve' | 'reject') => {
    setBusy(true);
    setError(null);
    const err = await sendAdjust('PATCH', { id: item.id, action, note });
    setBusy(false);
    if (err) return setError(err);
    onDone();
  };
  const late = lateLabel(daysLate(item.date, kstYmd(item.requestedAt)));
  // 계획 있는 날은 지금 근무에 다시 얹어 보여 준다 — 승인하면 이 값으로 들어간다
  const r = adjustedShift(base, item.kind, item.minutes, item.result);
  const text = [
    typeof r === 'string' || !r.segment ? itemText(item) : `${base ? `${fmtClockSegment(base)} → ` : ''}${fmtClockSegment(r.segment)}`,
    `+${fmtDuration(item.minutes)}`,
    item.reason,
    item.note,
  ].filter(Boolean).join(' · ');
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-body">{title}</span>
          <span className="block text-caption text-muted-foreground tabular">
            {text}
            {late && <span className="ml-2 ta-tone-warn">{late}</span>}
          </span>
        </span>
        {!rejecting && (
          <span className="flex shrink-0 items-center gap-3">
            <button type="button" className="fc-txt text-body" disabled={busy} onClick={() => setRejecting(true)}>반려</button>
            <button type="button" className="ta-btn-primary h-9 px-4" disabled={busy} onClick={() => act('approve')}>승인</button>
          </span>
        )}
      </div>
      {rejecting && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input aria-label="반려 사유" className="ta-input min-w-0 flex-1" placeholder="반려 사유 (근무자에게 보입니다)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" className="ta-btn" disabled={busy || !note.trim()} onClick={() => act('reject')}>반려</button>
          <button type="button" className="fc-txt text-body" onClick={() => setRejecting(false)}>취소</button>
        </div>
      )}
      {error && <p role="alert" className="m-0 mt-1 text-caption ta-tone-bad">{error}</p>}
    </div>
  );
}

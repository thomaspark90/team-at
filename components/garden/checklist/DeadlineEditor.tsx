'use client';

import { useState } from 'react';

// 체크 마감 시각(2026-12-11) — 요일별. 그날 이 시각이 지나면 누구도 체크 · 제출할 수 없다. 비워 두면 자정까지.
// 그 지점 관리 담당 · 운영진이 고친다. 바꾸면 바로 저장.

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 … 일
const NAME = ['일', '월', '화', '수', '목', '금', '토'];

export default function DeadlineEditor({ deadlines, onSave }: { deadlines: (string | null)[]; onSave: (weekday: number, time: string | null) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const summary = ORDER.filter((d) => deadlines[d]).map((d) => `${NAME[d]} ${deadlines[d]}`).join(' · ') || '없음 (자정까지)';
  return (
    <section className="ta-panel">
      <button type="button" className="flex min-h-9 w-full items-center justify-between gap-3 text-left text-body" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0">
          <span className="font-medium">체크 마감 시각</span> <span className="text-muted-foreground">{summary}</span>
        </span>
        <span className="shrink-0 text-muted-foreground">{open ? '접기' : '펼치기'}</span>
      </button>
      {open && (
        <>
          <p className="mt-2 text-caption text-muted-foreground">그날 이 시각이 지나면 누구도 체크 · 제출할 수 없습니다. 비워 두면 자정까지 열려 있습니다.</p>
          <ul className="mt-2 divide-y divide-border">
            {ORDER.map((d) => (
              <li key={d} className="flex items-center justify-between gap-3 py-2">
                <span className="text-body">{NAME[d]}요일</span>
                <span className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label={`${NAME[d]}요일 체크 마감 시각`}
                    className="ta-input w-[130px]"
                    value={deadlines[d] ?? ''}
                    onChange={(e) => e.target.value && void onSave(d, e.target.value)}
                  />
                  <button type="button" className="ta-btn" disabled={!deadlines[d]} onClick={() => onSave(d, null)}>
                    비우기
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

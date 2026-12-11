'use client';

import { useState } from 'react';
import Chevron from './Chevron';

// 체크 마감 시각(2026-12-11) — 요일별. 그날 이 시각이 지나면 누구도 체크 · 제출할 수 없다. 비워 두면 자정까지.
// 그 지점 관리 담당 · 운영진이 고친다. 바꾸면 바로 저장.

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 … 일
const NAME = ['일', '월', '화', '수', '목', '금', '토'];

export default function DeadlineEditor({ deadlines, onSave }: { deadlines: (string | null)[]; onSave: (weekday: number, time: string | null) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  // 요약 — 같은 시각끼리 묶어 한 줄씩(「화~목 · 일 19:00」). 일곱 요일이 모두 같으면 「매일 19:00」, 이어진 요일은 ~ 로 줄인다.
  const summary = (() => {
    const times = Array.from(new Set(ORDER.map((d) => deadlines[d]).filter((t): t is string => !!t))).sort();
    if (times.length === 0) return ['없음 (자정까지)'];
    if (times.length === 1 && ORDER.every((d) => deadlines[d])) return [`매일 ${times[0]}`];
    return times.map((t) => {
      const runs: number[][] = [];
      ORDER.forEach((d, i) => {
        if (deadlines[d] !== t) return;
        const last = runs[runs.length - 1];
        if (last && last[last.length - 1] === i - 1) last.push(i);
        else runs.push([i]);
      });
      const names = runs.map((r) => (r.length >= 3 ? `${NAME[ORDER[r[0]]]}~${NAME[ORDER[r[r.length - 1]]]}` : r.map((i) => NAME[ORDER[i]]).join(' · ')));
      return `${names.join(' · ')} ${t}`;
    });
  })();
  return (
    <section className={open ? 'pb-4' : undefined}>
      <button type="button" className="flex w-full items-center justify-between gap-3 py-3.5 text-left" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0">
          <span className="block text-caption text-muted-foreground">체크 기한</span>
          <span className="mt-0.5 block text-body">{summary.map((l) => (
              <span key={l} className="block">{l}</span>
            ))}</span>
        </span>
        <Chevron open={open} className="text-muted-foreground" />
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
                    aria-label={`${NAME[d]}요일 체크 기한`}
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

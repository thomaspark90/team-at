'use client';

import Link from 'next/link';
import { CELL, CELL_BODY, CELL_LABEL, type CellProps } from './settingCell';

// 체크 마감 시각(2026-12-11) — 요일별. 그날 이 시각이 지나면 누구도 체크 · 제출할 수 없다. 직접 정하지 않은 요일은 운영시간의 마감 종료 30분 뒤(자동).
// 그 지점 관리 담당 · 운영진이 고친다. 바꾸면 바로 저장.

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월 … 일
const NAME = ['일', '월', '화', '수', '목', '금', '토'];

export default function DeadlineEditor({ deadlines, manual, onSave, open, dim, onToggle }: { deadlines: (string | null)[]; manual: (string | null)[]; // manual = 직접 정한 값만
  onSave: (weekday: number, time: string | null) => Promise<boolean> } & CellProps) {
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
    <section className="contents">
      <button type="button" className={CELL(dim)} aria-expanded={open} onClick={onToggle}>
        <span className="min-w-0">
          <span className={CELL_LABEL(open)}>체크 기한</span>
          <span className="mt-0.5 block text-body">{summary.map((l) => (
              <span key={l} className="block">{l}</span>
            ))}</span>
        </span>
      </button>
      {open && (
        <div className={CELL_BODY}>
          {/* 상자 없이 — 요일 · 시각(누르면 시계) · 지우는 ×. 탭 · 조 목록과 같은 결(2026-12-11) */}
          <ul>
            {ORDER.map((d) => (
              <li key={d} className="flex min-h-11 items-center gap-2">
                <span className="flex-1 text-body">{NAME[d]}요일</span>
                {!manual[d] && deadlines[d] && <span className="text-caption text-muted-foreground">자동</span>}
                <input
                  type="time"
                  aria-label={`${NAME[d]}요일 체크 기한`}
                  className={`h-10 cursor-pointer bg-transparent text-right text-body outline-none ${manual[d] ? '' : 'text-muted-foreground'}`}
                  value={deadlines[d] ?? ''}
                  onChange={(e) => e.target.value && void onSave(d, e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`${NAME[d]}요일 체크 기한 자동으로`}
                  title="직접 정한 값을 지우고 운영시간을 따른다"
                  className="flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground disabled:invisible"
                  disabled={!manual[d]}
                  onClick={() => onSave(d, null)}
                >
                  <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          {/* 자동 기한의 바탕인 운영시간은 가든 설정에서 고친다(2026-12-15). 여는 조는 그 조 근무자 퇴근 시각까지 */}
          <p className="mt-2 text-caption text-muted-foreground">
            자동 = 마감 종료 30분 뒤 · 여는 조는 오픈 근무자 퇴근 시각까지.{' '}
            <Link href="/garden/settings#hours" className="underline underline-offset-2 hover:text-foreground">
              운영시간 ›
            </Link>
          </p>
        </div>
      )}
    </section>
  );
}

'use client';

import { addDays, kstToday } from '@/lib/teaching/kst';
import { weekLabel, weekStartOf } from '@/lib/schedule/time';

// 주 고르기 — 한 줄: ‹ 12/28 – 1/3 이번 주 ›(2026-12-29 대표 선택 W1안 — 알약 세 칸 · 두 줄 글자를 걷어 근무표가 더 위에서 시작하게).
// 양옆 화살표로 한 주씩 넘긴다. 이번 주가 아니면 가운데를 눌러 이번 주로 돌아온다.
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const arrow = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-title text-muted-foreground hover:text-foreground';

export default function WeekPicker({ week, onChange }: { week: string; onChange: (week: string) => void }) {
  const now = weekStartOf(kstToday());
  const away = week !== now;
  const label = (
    <>
      <span className="tabular">{md(week)} – {md(addDays(week, 6))}</span>
      <span className="text-caption text-muted-foreground">{weekLabel(week, now)}{away ? ' · 이번 주로' : ''}</span>
    </>
  );
  const mid = 'flex h-10 min-w-0 flex-1 items-baseline justify-center gap-2 whitespace-nowrap text-body leading-10';
  return (
    <div role="group" aria-label="주 고르기" className="-mx-3 flex w-[calc(100%+24px)] items-center sm:mx-0 sm:w-[320px]">
      <button type="button" aria-label="지난주" className={arrow} onClick={() => onChange(addDays(week, -7))}>‹</button>
      {away ? <button type="button" className={mid} onClick={() => onChange(now)}>{label}</button> : <span className={mid}>{label}</span>}
      <button type="button" aria-label="다음 주" className={arrow} onClick={() => onChange(addDays(week, 7))}>›</button>
    </div>
  );
}

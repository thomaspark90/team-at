'use client';

import { addDays, kstToday } from '@/lib/teaching/kst';
import { weekLabel, weekStartOf } from '@/lib/schedule/time';

// 주 고르기 — 고른 주를 가운데 두고 앞뒤 주를 나란히 놓는다(2026-12-16 대표 선택 B안).
// 양옆을 누르면 그 주가 가운데로 와서 몇 주 앞뒤든 이어서 갈 수 있다. 두 주 넘게 벗어나면 '이번 주로'가 나온다.
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export default function WeekPicker({ week, onChange }: { week: string; onChange: (week: string) => void }) {
  const now = weekStartOf(kstToday());
  const weeks = [addDays(week, -7), week, addDays(week, 7)];
  const far = week < addDays(now, -7) || week > addDays(now, 7);
  return (
    <div className="flex w-full flex-col items-center gap-2 sm:w-auto sm:flex-row sm:gap-3">
      <div role="group" aria-label="주 고르기" className="grid w-full grid-cols-3 gap-2 sm:w-[420px]">
        {weeks.map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={w === week}
            onClick={() => onChange(w)}
            className={`flex h-16 flex-col items-center justify-center rounded-full text-body ${w === week ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {weekLabel(w, now)}
            <span className="text-caption tabular text-muted-foreground">{md(w)} – {md(addDays(w, 6))}</span>
          </button>
        ))}
      </div>
      {far && <button type="button" className="ta-btn" onClick={() => onChange(now)}>이번 주로</button>}
    </div>
  );
}

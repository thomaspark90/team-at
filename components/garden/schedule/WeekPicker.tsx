'use client';

import { addDays, kstToday } from '@/lib/teaching/kst';
import { weekLabel, weekStartOf } from '@/lib/schedule/time';

// 주 고르기 — 고른 주를 가운데 두고 앞뒤 주를 나란히 놓는다(2026-12-16 대표 선택 B안).
// 양옆을 누르면 그 주가 가운데로 와서 몇 주 앞뒤든 이어서 갈 수 있다. 이번 주가 세 칸에서 벗어나면
// 이번 주가 있는 쪽 끝에 '이번 주' 칸이 하나 더 생긴다(2026-12-16 대표 선택 B안) — 앞날을 볼 때는 맨 왼쪽, 지난 주를 볼 때는 맨 오른쪽.
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export default function WeekPicker({ week, onChange }: { week: string; onChange: (week: string) => void }) {
  const now = weekStartOf(kstToday());
  const weeks = [addDays(week, -7), week, addDays(week, 7)];
  const far = week < addDays(now, -7) || week > addDays(now, 7);
  const ahead = week > now;
  const dates = (w: string) => `${md(w)}${far ? '–' : ' – '}${md(addDays(w, 6))}`; // 네 칸일 때는 붙여 써야 휴대폰 폭에 들어간다
  const cell = 'flex h-16 flex-col items-center justify-center whitespace-nowrap rounded-full text-body';
  const back = far && (
    <button type="button" onClick={() => onChange(now)} className={`${cell} text-foreground`}>
      {ahead ? '← 이번 주' : '이번 주 →'}
      <span className="text-caption tabular text-muted-foreground">{dates(now)}</span>
    </button>
  );
  return (
    <div
      role="group"
      aria-label="주 고르기"
      className={far ? `-mx-2 grid w-[calc(100%+16px)] gap-1 sm:mx-0 sm:w-[560px] ${ahead ? 'grid-cols-[1fr_1fr_1.15fr_1fr]' : 'grid-cols-[1fr_1.15fr_1fr_1fr]'}` : 'grid w-full grid-cols-3 gap-2 sm:w-[420px]'}
    >
      {ahead && back}
      {weeks.map((w) => (
        <button
          key={w}
          type="button"
          aria-pressed={w === week}
          onClick={() => onChange(w)}
          className={`${cell} ${w === week ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {weekLabel(w, now)}
          <span className="text-caption tabular text-muted-foreground">{dates(w)}</span>
        </button>
      ))}
      {!ahead && back}
    </div>
  );
}

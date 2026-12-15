'use client';

import type { Frequency } from '@/lib/checklist/types';

// 반복 고르기(2026-12-11 시안 A · 두 단계 알약) — 첫 줄 매일 · 매주 · 매월, 매주 · 매월이면 요일 하나, 매월이면 그 사이에 몇째 주. weekday 는 0=일.
// 업무 하나(ItemSheet)와 여러 개(BulkSheet)가 함께 쓴다. value 가 null 이면 아무것도 고르지 않은 상태.

export interface Repeat {
  frequency: Frequency;
  weekday: number | null;
  monthWeek?: number;
}

const MODES: { id: Frequency; label: string }[] = [
  { id: 'daily', label: '매일' },
  { id: 'weekly', label: '매주' },
  { id: 'monthly', label: '매월' },
];
export const DAYS = [
  { label: '월', weekday: 1 },
  { label: '화', weekday: 2 },
  { label: '수', weekday: 3 },
  { label: '목', weekday: 4 },
  { label: '금', weekday: 5 },
  { label: '토', weekday: 6 },
  { label: '일', weekday: 0 },
];
export const WEEKS = ['첫째', '둘째', '셋째', '넷째', '마지막'];
export const PILL = (on: boolean) => `h-9 rounded-full text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`;

export default function RepeatPicker({ value, onChange }: { value: Repeat | null; onChange: (patch: Record<string, unknown>) => void }) {
  const weekday = value?.weekday ?? 1;
  const week = value?.monthWeek ?? 1;
  return (
    <>
      <div className="-ml-1 mt-4 flex flex-wrap gap-0.5">
        {MODES.map((m) => {
          const on = value?.frequency === m.id;
          return (
            <button key={m.id} type="button" aria-pressed={on} className={`${PILL(on)} px-4`} onClick={() => !on && onChange(m.id === 'daily' ? { frequency: 'daily' } : { frequency: m.id, weekday })}>
              {m.label}
            </button>
          );
        })}
      </div>
      {value?.frequency === 'monthly' && (
        <div className="-ml-1 mt-2 flex flex-wrap gap-0.5">
          {WEEKS.map((w, n) => {
            const on = week === n + 1;
            return (
              <button key={w} type="button" aria-pressed={on} className={`${PILL(on)} px-3.5`} onClick={() => !on && onChange({ frequency: 'monthly', weekday, monthWeek: n + 1 })}>
                {w}
              </button>
            );
          })}
        </div>
      )}
      {value && value.frequency !== 'daily' && (
        <div className="-ml-1 mt-2 flex flex-wrap gap-0.5">
          {DAYS.map((d) => {
            const on = value.weekday === d.weekday;
            return (
              <button key={d.label} type="button" aria-pressed={on} aria-label={`${d.label}요일`} className={`${PILL(on)} w-9`} onClick={() => !on && onChange({ frequency: value.frequency, weekday: d.weekday })}>
                {d.label}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

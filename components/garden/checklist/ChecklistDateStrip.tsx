'use client';

import { useEffect, useRef, useState } from 'react';
import { addDays, dowOf } from '@/lib/teaching/kst';
import type { OverviewDay } from '@/lib/checklist/overview';
import type { ShiftType } from '@/lib/checklist/types';
import type { StoreId } from '@/lib/types';
import { progressTone } from './progressTone';

// 체크 화면의 날짜 줄(2026-12-11) — 한 번에 5일: 오늘을 가운데 두고 ±1일은 온전히, ±2일은 화면 양끝에 반쯤 걸쳐 「밀 수 있다」는 걸 보여 준다.
// 그래서 줄은 페이지 여백 밖(화면 끝)까지 나가고 한 칸은 줄 너비의 1/4 이다. 지난 4주까지 밀어 볼 수 있다.
// 누구나 지난 날을 눌러 볼 수 있지만 체크는 오늘만 된다(서버 openRun 이 막는다). 기록이 없는 날(휴무·운영 전)과 앞날은 눌리지 않는다.
// 날짜 아래 점의 파스텔 색이 그날 완수율이다(progressTone).

const DAYS_BACK = 27;
const DAYS_AHEAD = 2; // 오늘이 가운데 오도록 채우는 앞날(눌리지 않음)

export default function ChecklistDateStrip({
  store,
  shiftType,
  today,
  value,
  live,
  onChange,
}: {
  store: StoreId;
  shiftType: ShiftType;
  today: string;
  value: string;
  /** 지금 화면에 떠 있는 장의 완수율 — 체크하는 대로 그 날짜에 바로 반영한다 */
  live?: { date: string; pct: number } | null;
  onChange: (date: string) => void;
}) {
  const [days, setDays] = useState<OverviewDay[] | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const todayCell = useRef<HTMLButtonElement>(null);
  const from = addDays(today, -DAYS_BACK);

  useEffect(() => {
    let alive = true;
    fetch(`/api/garden-checklist/overview?store=${store}&shiftType=${shiftType}&from=${from}&to=${today}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => alive && Array.isArray(j?.days) && setDays(j.days))
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [store, shiftType, from, today]);

  // 처음에는 오늘을 가운데에
  useEffect(() => {
    const el = row.current;
    const cell = todayCell.current;
    if (el && cell) el.scrollLeft = cell.offsetLeft - (el.clientWidth - cell.offsetWidth) / 2;
  }, [today]);

  const dates = Array.from({ length: DAYS_BACK + 1 + DAYS_AHEAD }, (_, i) => addDays(from, i));
  return (
    <div ref={row} role="tablist" aria-label="날짜" className="relative -mx-6 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {dates.map((date) => {
        const d = days?.find((x) => x.date === date);
        const p = live?.date === date ? live.pct : d?.items?.length ? Math.round((d.items.filter((i) => i.done).length / d.items.length) * 100) : null;
        const on = date === value;
        return (
          <button
            key={date}
            ref={date === today ? todayCell : undefined}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={date > today || (p == null && date !== today)}
            onClick={() => onChange(date)}
            className="shrink-0 grow-0 basis-1/4 snap-center px-1"
          >
            <span className={`flex h-12 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-2xl text-body leading-none ${on ? 'bg-muted/60 text-foreground' : p == null ? 'text-muted-foreground/50' : 'text-muted-foreground'}`}>
              <span>
                {Number(date.slice(8, 10))} {dowOf(date)}
              </span>
              <span aria-hidden className="h-1 w-4 rounded-full" style={{ background: p != null ? progressTone(p) : 'transparent' }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { addDays, dowOf } from '@/lib/teaching/kst';
import type { OverviewDay } from '@/lib/checklist/overview';
import type { ShiftType } from '@/lib/checklist/types';
import type { StoreId } from '@/lib/types';

// 체크 화면의 날짜 줄(2026-12-11, 시안 B) — 현황 달력과 같은 칸(날짜 + 완수율, 아래에서 차오르는 면)을 한 번에 4일씩 보여 주고 좌우로 밀어 넘긴다.
// 지난 4주까지. 누구나 지난 날을 눌러 볼 수 있지만 체크는 오늘만 된다(서버 openRun 이 막는다). 기록이 없는 날(휴무·운영 전)은 눌리지 않는다.

const DAYS_BACK = 27;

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
  /** 지금 화면에 떠 있는 장의 완수율 — 체크하는 대로 그 날짜 칸에 바로 반영한다 */
  live?: { date: string; pct: number } | null;
  onChange: (date: string) => void;
}) {
  const [days, setDays] = useState<OverviewDay[] | null>(null);
  const row = useRef<HTMLDivElement>(null);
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

  // 처음에는 오늘이 오른쪽 끝에 오게
  const loaded = days !== null;
  useEffect(() => {
    if (row.current) row.current.scrollLeft = row.current.scrollWidth;
  }, [loaded]);

  const dates = Array.from({ length: DAYS_BACK + 1 }, (_, i) => addDays(from, i));
  return (
    <div ref={row} role="tablist" aria-label="날짜" className="flex min-w-0 flex-1 snap-x snap-mandatory gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {dates.map((date) => {
        const d = days?.find((x) => x.date === date);
        const p = live?.date === date ? live.pct : d?.items?.length ? Math.round((d.items.filter((i) => i.done).length / d.items.length) * 100) : null;
        const on = date === value;
        const full = p === 100;
        return (
          <button
            key={date}
            type="button"
            role="tab"
            aria-selected={on}
            disabled={p == null && date !== today}
            onClick={() => onChange(date)}
            className={`flex h-[52px] shrink-0 grow-0 basis-[calc((100%-18px)/4)] snap-start flex-col items-center justify-center rounded-md text-body leading-tight ${
              p == null ? 'text-muted-foreground/50' : full ? 'bg-emerald-600 text-background' : 'bg-muted/40'
            } ${on ? 'ring-2 ring-inset ring-foreground' : ''}`}
            style={p != null && !full ? { background: `linear-gradient(to top, hsl(160 55% ${p < 80 ? 84 : 76}%) ${p}%, hsl(40 10% 94%) ${p}%)`, color: 'hsl(0 0% 7%)' } : undefined}
          >
            <span>
              {Number(date.slice(8, 10))} {dowOf(date)}
            </span>
            <span className="text-[11px] opacity-80">{p != null ? `${p}%` : '–'}</span>
          </button>
        );
      })}
    </div>
  );
}

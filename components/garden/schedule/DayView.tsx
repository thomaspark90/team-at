'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import { addDays, fmtMd, kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import DayCrewBars from './DayCrewBars';
import DayPicker from './DayPicker';

// 근무표 일 보기(2026-12-29 대표 선택 A안) — 하루를 주 보기와 같은 시간 막대로 크게 본다. 보기 전용.
// 위의 요일 띠로 같은 주의 다른 날로 바로 간다. 주 · 월 보기와 고른 날짜를 나눠 쓴다.
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

export default function DayView({ store, date, onDate, aside }: { store: StoreId; date: string; onDate: (date: string) => void; aside?: ReactNode }) { // aside — 날 고르기 줄 오른쪽 끝(일 · 주 · 월)
  const today = kstToday();
  const weekStart = weekStartOf(date);
  const [week, setWeek] = useState<WeekData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let on = true; // 주 · 지점을 빨리 바꾸면 늦게 온 앞 응답은 버린다
    setWeek(null);
    setError(null);
    fetch(`/api/garden-schedule?store=${store}&week=${weekStart}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error);
        if (on) setWeek(j as WeekData);
      })
      .catch((e: Error) => on && setError(e.message || '불러오지 못했습니다.'));
    return () => {
      on = false;
    };
  }, [store, weekStart]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <DayPicker date={date} onChange={onDate} />
        {aside && <div className="sm:ml-auto">{aside}</div>}
      </div>
      <div role="group" aria-label="이 주의 날" className="grid grid-cols-7 border-b border-border pb-2 sm:w-[420px]">
        {DOW.map((w, i) => {
          const d = addDays(weekStart, i);
          const on = d === date;
          return (
            <button key={d} type="button" aria-pressed={on} aria-label={fmtMd(d)} onClick={() => onDate(d)} className="flex min-h-10 flex-col items-center gap-1 hover:bg-accent">
              <span className="text-caption text-muted-foreground">{w}</span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-body tabular ${on ? 'bg-foreground text-background' : d === today ? 'ring-1 ring-inset ring-foreground' : ''}`}>{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
      {!week && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {week && (
        <section aria-live="polite">
          <h2 className="m-0 text-title">{fmtMd(date)}</h2>
          <DayCrewBars weeks={[week]} store={store} date={date} />
        </section>
      )}
    </div>
  );
}

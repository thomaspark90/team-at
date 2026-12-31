'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import DayCrewBars from './DayCrewBars';
import DayStrip from './DayStrip';

// 근무표 일 보기(2026-12-29 대표 선택 A안) — 하루를 주 보기와 같은 시간 막대로 크게 본다. 보기 전용.
// 날짜는 근무 정리와 같은 날짜 띠 하나로 고른다(같은 날 대표 선택 PC C안 — ← 오늘 · 어제 · 내일 네 칸과 요일 띠 두 벌을 걷어냄). 주 · 월 보기와 고른 날짜를 나눠 쓴다.

export default function DayView({ store, date, onDate, aside, focus = null }: { store: StoreId; date: string; onDate: (date: string) => void; aside?: ReactNode; focus?: number | null }) { // aside — 날 고르기 줄 오른쪽 끝(일 · 주 · 월)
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
        <div className="min-w-0 basis-full sm:basis-0 sm:flex-1"><DayStrip date={date} today={today} ahead={62} onChange={onDate} /></div>
        {aside && <div className="w-full sm:ml-auto sm:w-auto">{aside}</div>}
      </div>
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
      {!week && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {week && (
        <section aria-live="polite">
          <h2 className="m-0 text-title">{fmtMd(date)}</h2>
          <DayCrewBars weeks={[week]} store={store} date={date} focus={focus} />
        </section>
      )}
    </div>
  );
}

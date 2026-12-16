'use client';

import { useEffect, useMemo, useState } from 'react';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { monthWeeks, peopleByDay } from '@/lib/schedule/month';
import { weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import MonthPicker from './MonthPicker';

// 근무표 월 보기 — 날짜마다 인원수, 날짜를 누르면 아래에 그날 근무자. PC 는 칸 안에 이름·시간까지(2026-12-16 대표 선택 A안).
// 보기 전용이다. 작성·배포는 주 보기에서 하므로 고른 날의 주로 가는 버튼을 둔다.
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

export default function MonthCalendar({ store, date, onDate, onOpenWeek }: { store: StoreId; date: string; onDate: (date: string) => void; onOpenWeek: (weekStart: string) => void }) {
  const today = kstToday();
  const month = date.slice(0, 7);
  const [weeks, setWeeks] = useState<WeekData[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let on = true; // 달·지점을 빨리 바꾸면 늦게 온 앞 응답은 버린다
    setWeeks(null);
    setError(null);
    Promise.all(
      monthWeeks(month).map(async (w) => {
        const r = await fetch(`/api/garden-schedule?store=${store}&week=${w}`, { cache: 'no-store' });
        const j = await r.json();
        if (!r.ok || j.error) throw new Error(j.error);
        return j as WeekData;
      }),
    )
      .then((list) => on && setWeeks(list))
      .catch((e: Error) => on && setError(e.message || '불러오지 못했습니다.'));
    return () => {
      on = false;
    };
  }, [store, month]);

  const people = useMemo(() => peopleByDay(weeks ?? [], store), [weeks, store]);
  const picked = people.get(date) ?? [];
  const pickedWeek = weeks?.find((w) => w.days.includes(date));
  const draft = weeks?.find((w) => !w.published && w.days[6] >= today && w.days.some((d) => d.startsWith(month)));

  return (
    <div className="space-y-8">
      <MonthPicker month={month} onChange={(m) => onDate(today.startsWith(m) ? today : `${m}-01`)} />
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
      {!weeks && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {weeks && (
        <>
          <div>
            <div className="grid grid-cols-7 border-b border-foreground pb-2">
              {DOW.map((d) => <span key={d} className="text-center text-caption text-muted-foreground sm:pl-4 sm:text-left">{d}</span>)}
            </div>
            {weeks.map((w) => (
              <div key={w.weekStart} className="grid grid-cols-7 border-b border-border">
                {w.days.map((d) => {
                  if (!d.startsWith(month)) return <span key={d} />;
                  const list = people.get(d) ?? [];
                  const on = d === date;
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${fmtMd(d)} ${list.length ? `${list.length}명` : w.published ? '근무 없음' : '배포 전'}`}
                      onClick={() => onDate(d)}
                      className="flex min-h-[64px] min-w-0 flex-col items-center gap-1 py-2 hover:bg-accent sm:min-h-[128px] sm:items-start sm:px-2"
                    >
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-body tabular ${on ? 'bg-foreground text-background' : d === today ? 'ring-1 ring-inset ring-foreground' : ''}`}>{Number(d.slice(8))}</span>
                      <span className="text-caption tabular text-muted-foreground sm:hidden">{list.length ? `${list.length}명` : w.published ? '' : '–'}</span>
                      <span className="hidden w-full flex-col text-left text-caption sm:flex">
                        {list.map((p) => <span key={p.staffId} className="truncate">{p.name} <span className="tabular text-muted-foreground">{p.time}</span></span>)}
                        {!list.length && !w.published && <span className="text-muted-foreground">–</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
            {draft && <p className="m-0 mt-3 text-caption text-muted-foreground">{fmtMd(draft.days.find((d) => d.startsWith(month))!)}부터 배포 전{draft.editor && ' · 직원에게 안 보임'}</p>}
          </div>
          <section aria-live="polite">
            <div className="flex items-center justify-between gap-3">
              <h2 className="m-0 text-title">{fmtMd(date)}</h2>
              <button type="button" className="ta-btn" onClick={() => onOpenWeek(weekStartOf(date))}>이 주 보기</button>
            </div>
            <ul className="m-0 mt-3 list-none divide-y divide-border p-0 sm:max-w-[420px]">
              {picked.map((p) => (
                <li key={p.staffId} className="flex justify-between gap-4 py-3 text-body">
                  <span>{p.name}</span>
                  <span className="tabular">{p.time}</span>
                </li>
              ))}
              {!picked.length && <li className="py-3 text-body text-muted-foreground">{pickedWeek?.published || pickedWeek?.editor ? '근무가 없습니다.' : '아직 배포되지 않았습니다.'}</li>}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

'use client';

import { crewDefsFor, crewsOfDay } from '@/lib/schedule/crews';
import { peopleByDay, shiftsByDay } from '@/lib/schedule/month';
import { hourlyStaff, hourRange } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import CrewBars from './CrewBars';

// 고른 하루의 근무 — 주 보기와 같은 시간 막대(CrewBars). 월 보기의 고른 날과 일 보기가 같이 쓴다.
// 휴대폰은 막대가 좁아 이름 · 시각을 글자로도 보여 준다.
export default function DayCrewBars({ weeks, store, date }: { weeks: WeekData[]; store: StoreId; date: string }) {
  const picked = peopleByDay(weeks, store).get(date) ?? [];
  const week = weeks.find((w) => w.days.includes(date));
  if (!picked.length) return <p className="m-0 py-3 text-body text-muted-foreground">{week?.published || week?.editor ? '근무가 없습니다.' : '아직 배포되지 않았습니다.'}</p>;
  const nameOf = new Map(weeks.flatMap((w) => w.staff.map((s) => [s.id, s.name] as const)));
  const name = (id: number) => nameOf.get(id) ?? '';
  const shifts = shiftsByDay(weeks, store).get(date) ?? [];
  const [from, to] = hourRange(shifts, 6, 7, 22); // 주 보기와 같은 범위
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  return (
    <>
      <div className="mt-4">
        <CrewBars days={[{ d: date, crews: crewsOfDay(shifts, name, undefined, crewDefsFor(store, date)), counts: hourlyStaff(shifts, from, to).map((ids) => ids.length), noLead: hours.map(() => false) }]} hours={hours} nameOf={name} store={store} />
      </div>
      <ul className="m-0 mt-3 list-none divide-y divide-border p-0 sm:hidden">
        {picked.map((p) => (
          <li key={p.staffId} className="flex justify-between gap-4 py-3 text-body">
            <span>{p.name}</span>
            <span className="tabular">{p.time}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

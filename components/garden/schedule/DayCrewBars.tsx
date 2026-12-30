'use client';

import { CREW_LABEL, crewDefsFor, crewRows, crewsOfDay } from '@/lib/schedule/crews';
import { awayByDay, peopleByDay, shiftsByDay } from '@/lib/schedule/month';
import { hourlyStaff, hourRange } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import CrewBars from './CrewBars';
import { crewGradient } from './crewColors';

// 고른 하루의 근무 — 주 보기와 같은 시간 막대(CrewBars). 월 보기의 고른 날과 일 보기가 같이 쓴다.
// 막대는 화면 폭에 맞춰 하루 전체를 한 번에 보여 주고(CrewBars fit), 그 아래 이름 · 시각을 글자로도 적는다 — 기기 구분 없이(2026-12-30 대표 선택. 터치 화면은 막대에 마우스를 올릴 수 없어 시각을 볼 길이 없었다). 넓은 화면은 2 · 3단. 순서는 막대 · 월 보기 PC 칸과 같다(2026-12-30 대표 지시) — 오픈 → 미들 → 마감, 조 안은 출근 → 퇴근 → 이름(crewRows). 조는 이름 앞 색 알약으로.
export default function DayCrewBars({ weeks, store, date }: { weeks: WeekData[]; store: StoreId; date: string }) {
  const picked = peopleByDay(weeks, store).get(date) ?? [];
  const week = weeks.find((w) => w.days.includes(date));
  if (!picked.length) return <p className="m-0 py-3 text-body text-muted-foreground">{week?.published || week?.editor ? '근무가 없습니다.' : '아직 배포되지 않았습니다.'}</p>;
  const nameOf = new Map(weeks.flatMap((w) => w.staff.map((s) => [s.id, s.name] as const)));
  const name = (id: number) => nameOf.get(id) ?? '';
  const shifts = shiftsByDay(weeks, store).get(date) ?? [];
  const [from, to] = hourRange(shifts, 6, 7, 22); // 주 보기와 같은 범위
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const crews = crewsOfDay(shifts, name, undefined, crewDefsFor(store, date));
  const timeOf = new Map(picked.map((p) => [p.staffId, p.time]));
  const pt = new Set(weeks.flatMap((w) => w.staff.filter((s) => s.employment === 'part_time').map((s) => s.id)));
  const partTime = (id: number) => pt.has(id); // 파트타임은 이름 옆 회색 「PT」(2026-12-30 대표 결정)
  const away = awayByDay(weeks, store).get(date) ?? []; // 휴가자 — 명단 맨 아래 회색(2026-12-30 대표 지시)
  return (
    <>
      <div className="mt-4">
        <CrewBars days={[{ d: date, crews, counts: hourlyStaff(shifts, from, to).map((ids) => ids.length), noLead: hours.map(() => false), away }]} hours={hours} nameOf={name} store={store} fit partTime={partTime} />
      </div>
      <ul className="m-0 mt-3 list-none gap-x-12 p-0 sm:columns-2 lg:columns-3">
        {crewRows(crews).flatMap(({ key, people }) =>
          people.map((p) => (
            <li key={p.id} data-staff={p.id} className="flex break-inside-avoid items-center justify-between gap-4 border-t border-border py-3 text-body">
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden className="inline-block h-[10px] w-[18px] shrink-0 rounded-full" style={{ background: crewGradient(key) }} />
                <span className="truncate">{name(p.id)}{partTime(p.id) && <span className="ml-1 text-caption text-muted-foreground">PT</span>}</span>
                <span className="sr-only">{CREW_LABEL[key]}</span>
              </span>
              <span className="shrink-0 tabular">{timeOf.get(p.id)}</span>
            </li>
          )),
        )}
        {away.map((p) => (
          <li key={`away${p.staffId}`} data-staff={p.staffId} className="flex break-inside-avoid items-center justify-between gap-4 border-t border-border py-3 text-body text-muted-foreground">
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden className="inline-block w-[18px] shrink-0" />
              <span className="truncate">{p.name}{partTime(p.staffId) && <span className="ml-1 text-caption">PT</span>}</span>
            </span>
            <span className="shrink-0">휴가</span>
          </li>
        ))}
      </ul>
    </>
  );
}

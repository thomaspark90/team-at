'use client';

import { CREW_LABEL, crewDefsFor, crewRows, crewsOfDay } from '@/lib/schedule/crews';
import { awayByDay, peopleByDay, shiftsByDay } from '@/lib/schedule/month';
import { hourlyStaff, hourRange } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import CrewBars from './CrewBars';
import { crewGradient } from './crewColors';

// 고른 하루의 근무 — 주 보기와 같은 시간 막대(CrewBars). 월 보기의 고른 날과 일 보기가 같이 쓴다.
// 막대는 화면 폭에 맞춰 하루 전체를 한 번에 보여 주고(CrewBars fit), 그 아래 이름 · 시각을 글자로도 적는다 — 기기 구분 없이(터치 화면은 막대에 마우스를 올릴 수 없다).
// 글자 명단은 조별 묶음(2026-12-30 대표 선택 · 시안 2안 — 사람마다 가로줄을 긋던 명단이 폰에서 너무 길었다): 조마다 머리 한 줄(조 색 · 조 이름 · 그 조에서 가장 흔한 시각 · 인원), 이름은 옆으로 흘려 적고 머리의 시각과 다른 사람만 이름 옆에 시각. 파트타임은 이름 옆 「PT」, 휴가자는 맨 아래 회색 묶음.
// 순서는 막대 · 월 보기 칸과 같다 — 오픈 → 미들 → 마감, 조 안은 출근 → 퇴근 → 이름(crewRows).
const commonTime = (times: string[]) => times.reduce((best, t) => (times.filter((x) => x === t).length > times.filter((x) => x === best).length ? t : best), times[0] ?? '');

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
      <div className="mt-5 grid gap-3">
        {crewRows(crews).map(({ key, people }) => {
          const main = commonTime(people.map((p) => timeOf.get(p.id) ?? ''));
          return (
            <div key={key}>
              <div className="flex items-center gap-2 text-caption text-muted-foreground">
                <span aria-hidden className="inline-block h-[10px] w-[18px] shrink-0 rounded-full" style={{ background: crewGradient(key) }} />
                <span className="font-medium text-foreground">{CREW_LABEL[key]}</span>
                <span className="tabular">{main} · {people.length}명</span>
              </div>
              <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0 pl-[26px] text-body leading-7">
                {people.map((p) => (
                  <li key={p.id} data-staff={p.id} className="whitespace-nowrap">
                    {name(p.id)}
                    {partTime(p.id) && <span className="ml-1 text-caption text-muted-foreground">PT</span>}
                    {timeOf.get(p.id) !== main && <span className="ml-1 text-caption tabular text-muted-foreground">{timeOf.get(p.id)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {away.length > 0 && (
          <div className="text-muted-foreground">
            <div className="pl-[26px] text-caption">휴가 · {away.length}명</div>
            <ul className="m-0 flex list-none flex-wrap gap-x-4 p-0 pl-[26px] text-body leading-7">
              {away.map((p) => (
                <li key={p.staffId} data-staff={p.staffId} className="whitespace-nowrap">
                  {p.name}
                  {partTime(p.staffId) && <span className="ml-1 text-caption">PT</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}

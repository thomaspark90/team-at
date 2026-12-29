'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { CREW_KEYS, CREW_LABEL, crewDefsFor, crewRows, crewsOfDay } from '@/lib/schedule/crews';
import { monthWeeks, peopleByDay, shiftsByDay } from '@/lib/schedule/month';
import { hourRange, weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import DayCrewBars from './DayCrewBars';
import MiniBar from './MiniBar';
import { crewGradient } from './crewColors';
import MonthPicker from './MonthPicker';

// 근무표 월 보기 — 날짜마다 인원수, 날짜를 누르면 아래에 그날 근무자. PC 는 칸 안에 이름·시간까지(2026-12-16 대표 선택 A안).
// 주 보기와 같은 맥락(2026-12-29 대표 선택 A안 · M1): PC 칸에는 이름 옆에 미니 시간 막대(조 색, 오픈 → 미들 → 마감 순)를 두고, 고른 날은 주 보기와 같은 시간 막대(DayCrewBars)로 보여 준다. 칸에 시각 숫자는 없다.
// 보기 전용이다. 작성·배포는 주 보기에서 하므로 고른 날의 주로 가는 버튼을 둔다.
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

export default function MonthCalendar({ store, date, onDate, onOpenWeek, aside }: { store: StoreId; date: string; onDate: (date: string) => void; onOpenWeek: (weekStart: string) => void; aside?: ReactNode }) { // aside — 달 고르기 줄 오른쪽 끝(일 · 주 · 월)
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
  // 날짜별 조 — 주 보기와 같은 규칙(lib/schedule/crews)
  const crews = useMemo(() => {
    const nameOf = new Map((weeks ?? []).flatMap((w) => w.staff.map((s) => [s.id, s.name] as const)));
    const name = (id: number) => nameOf.get(id) ?? '';
    const byDay = shiftsByDay(weeks ?? [], store);
    return { name, byDay, of: new Map(Array.from(byDay).map(([d, list]) => [d, crewsOfDay(list, name, undefined, crewDefsFor(store, d))] as const)) };
  }, [weeks, store]);
  // 미니 막대의 시간 범위 — 달 전체에 하나를 써서 칸끼리 막대 위치를 견줄 수 있게
  const [FROM, TO] = useMemo(() => hourRange(Array.from(crews.byDay.values()).flat(), 6, 7, 22), [crews]);
  const draft = weeks?.find((w) => !w.published && w.days[6] >= today && w.days.some((d) => d.startsWith(month)));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <MonthPicker month={month} onChange={(m) => onDate(today.startsWith(m) ? today : `${m}-01`)} />
        {aside && <div className="sm:ml-auto">{aside}</div>}
      </div>
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
      {!weeks && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {weeks && (
        <>
          <div>
            <ul className="m-0 mb-2 hidden list-none items-center gap-3 p-0 text-caption text-muted-foreground sm:flex" aria-label="조 범례">
              {CREW_KEYS.map((k) => (
                <li key={k} className="flex items-center gap-1">
                  <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: crewGradient(k) }} />
                  {CREW_LABEL[k]}
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-7 border-b border-foreground pb-2">
              {DOW.map((d) => <span key={d} className="text-center text-caption text-muted-foreground sm:pl-4 sm:text-left">{d}</span>)}
            </div>
            {weeks.map((w) => (
              <div key={w.weekStart} className="grid grid-cols-7 border-b border-border">
                {w.days.map((d) => {
                  if (!d.startsWith(month)) return <span key={d} />;
                  const list = people.get(d) ?? [];
                  const timeOf = new Map(list.map((p) => [p.staffId, p.time]));
                  const dayCrews = crews.of.get(d);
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
                        {dayCrews &&
                          crewRows(dayCrews).flatMap(({ key, people: members }) =>
                            members.map((p) => (
                              <span key={p.id} data-staff={p.id} className="flex h-[18px] items-center gap-2" title={`${crews.name(p.id)} · ${CREW_LABEL[key]} ${timeOf.get(p.id) ?? ''}`}>
                                <span className="w-[44px] shrink-0 truncate">{crews.name(p.id)}</span>
                                <MiniBar segments={p.segments} crew={key} from={FROM * 60} to={TO * 60} />
                              </span>
                            )),
                          )}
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
            <DayCrewBars weeks={weeks} store={store} date={date} />
          </section>
        </>
      )}
    </div>
  );
}

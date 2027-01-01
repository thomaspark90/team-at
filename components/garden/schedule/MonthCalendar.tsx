'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fmtMd, kstToday } from '@/lib/teaching/kst';
import { CREW_KEYS, CREW_LABEL, crewDefsFor, crewRows, crewsOfDay } from '@/lib/schedule/crews';
import { awayByDay, elsewhereByDay, monthWeeks, peopleByDay, shiftsByDay } from '@/lib/schedule/month';
import { fmtSegment, hourRange, weekStartOf } from '@/lib/schedule/time';
import type { WeekData } from '@/lib/schedule/types';
import { STORES, type StoreId } from '@/lib/types';
import DayCrewBars from './DayCrewBars';
import MiniBar from './MiniBar';
import { crewGradient } from './crewColors';
import MonthPicker from './MonthPicker';

// 근무표 월 보기 — 날짜마다 인원수, 날짜를 누르면 아래에 그날 근무자. PC 는 칸 안에 이름·시간까지(2026-12-16 대표 선택 A안).
// 주 보기와 같은 맥락(2026-12-29 대표 선택 A안 · M1): PC 칸에는 이름 옆에 미니 시간 막대(조 색, 오픈 → 미들 → 마감 순)를 두고, 고른 날은 주 보기와 같은 시간 막대(DayCrewBars)로 보여 준다. 칸에 시각 숫자는 없다.
// 폰 칸도 PC 와 같은 순서로 이름을 적는다(2026-12-30 대표 선택 — 12-29 의 조별 막대 + 인원수 2안을 대신함). 폭이 46px 안팎이라 미니 막대 대신 조 색 세로 띠 — 조마다 하나로 길게 잇는다(같은 날 대표 지시. 이름마다 짧은 띠를 두니 복잡해 보였다). 시각은 날짜를 눌러 본다.
// 휴가자(연차 · 병가 · 오프 · 대체휴무, 2026-12-30 대표 지시)는 근무자 줄 아래에 회색 이름으로 — 누구에게나 보이고 종류는 적지 않는다(WeekData.away).
// 「내 스케줄」(focus = 내 직원 id, 2026-12-29 대표 지시)을 켜면 내가 근무하지 않는 날은 날짜 숫자가 색 없이 30% 로 흐려진다(사람 줄의 50% 보다 더 옅게 — 같은 날 대표 지시). 이 달에 내 근무가 하루도 없으면 흐리지 않는다(칸의 사람 줄은 페이지가 data-staff 로 가린다).
// 보기 전용이다. 작성·배포는 주 보기에서 하므로 고른 날의 주로 가는 버튼을 둔다.
const NAME = 'min-w-0 overflow-hidden whitespace-nowrap sm:w-[44px] sm:shrink-0 sm:text-ellipsis'; // 칸의 이름 — 폰은 남는 폭 전부(넘치면 자름), PC 는 44px(이름 26px + 「PT」)
const PT = <span className="ml-[2px] text-[9px] text-muted-foreground">PT</span>; // 칸 안에서만 9px — 폰 칸(46px 안팎)에 이름과 같이 들어가게(2026-12-30 대표 지시 「폰트 작게」. 캡션 12px 램프의 예외)
const DOW = ['월', '화', '수', '목', '금', '토', '일'];

export default function MonthCalendar({ store, date, onDate, onOpenWeek, aside, focus = null }: { store: StoreId; date: string; onDate: (date: string) => void; onOpenWeek: (weekStart: string) => void; aside?: ReactNode; focus?: number | null }) { // aside — 달 고르기 줄 오른쪽 끝(일 · 주 · 월)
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
  // 파트타임은 이름 옆 작은 회색 「PT」(2026-12-30 대표 결정) — 폰 칸에도
  const partTime = useMemo(() => {
    const pt = new Set((weeks ?? []).flatMap((w) => w.staff.filter((s) => s.employment === 'part_time').map((s) => s.id)));
    return (id: number) => pt.has(id);
  }, [weeks]);
  const away = useMemo(() => awayByDay(weeks ?? [], store), [weeks, store]);
  // 날짜별 조 — 주 보기와 같은 규칙(lib/schedule/crews)
  const crews = useMemo(() => {
    const nameOf = new Map((weeks ?? []).flatMap((w) => w.staff.map((s) => [s.id, s.name] as const)));
    const name = (id: number) => nameOf.get(id) ?? '';
    const byDay = shiftsByDay(weeks ?? [], store);
    return { name, byDay, of: new Map(Array.from(byDay).map(([d, list]) => [d, crewsOfDay(list, name, undefined, crewDefsFor(store, d))] as const)) };
  }, [weeks, store]);
  // 미니 막대의 시간 범위 — 달 전체에 하나를 써서 칸끼리 막대 위치를 견줄 수 있게
  const [FROM, TO] = useMemo(() => hourRange(Array.from(crews.byDay.values()).flat(), 6, 7, 22), [crews]);
  // 내가 근무하는 날 — 「내 스케줄」을 켰고 이 달에 내 근무가 있을 때만
  // 다른 지점에서 근무하는 날도 내가 근무하는 날이다 — 칸에 점선 테두리의 지점 이름으로 적는다(2026-12-31 대표 선택 · 두 지점 시안 2안)
  const elsewhere = useMemo(() => (focus == null ? null : elsewhereByDay(weeks ?? [], store, focus)), [weeks, store, focus]);
  const myDays = useMemo(() => {
    if (focus == null) return null;
    const days = new Set(Array.from(crews.byDay).filter(([d, list]) => d.startsWith(month) && list.some((s) => s.staffId === focus)).map(([d]) => d));
    Array.from(elsewhere?.keys() ?? []).filter((d) => d.startsWith(month)).forEach((d) => days.add(d));
    return days.size ? days : null;
  }, [crews, focus, month, elsewhere]);
  const draft = weeks?.find((w) => !w.published && w.days[6] >= today && w.days.some((d) => d.startsWith(month)));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <MonthPicker month={month} onChange={(m) => onDate(today.startsWith(m) ? today : `${m}-01`)} />
        {aside && <div className="w-full sm:ml-auto sm:w-auto">{aside}</div>}
      </div>
      {error && <p className="m-0 text-body ta-tone-bad">{error}</p>}
      {!weeks && !error && <p className="m-0 text-body text-muted-foreground">불러오는 중…</p>}
      {weeks && (
        <>
          <div>
            <ul className="m-0 mb-2 flex list-none items-center gap-3 p-0 text-caption text-muted-foreground" aria-label="조 범례">
              {CREW_KEYS.map((k) => (
                <li key={k} className="flex items-center gap-1">
                  <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: crewGradient(k) }} />
                  {CREW_LABEL[k]}
                </li>
              ))}
              <li>회색 이름 휴가</li>
              {elsewhere != null && Array.from(elsewhere.keys()).some((d) => d.startsWith(month)) && (
                <li className="flex items-center gap-1">
                  <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full border border-dashed border-foreground" />
                  다른 지점
                </li>
              )}
            </ul>
            <div className="grid grid-cols-7 border-b border-foreground pb-2">
              {DOW.map((d) => <span key={d} className="text-center text-caption text-muted-foreground sm:pl-4 sm:text-left">{d}</span>)}
            </div>
            {weeks.map((w) => (
              <div key={w.weekStart} className="grid grid-cols-7 border-b border-border">
                {w.days.map((d) => {
                  if (!d.startsWith(month)) return <span key={d} />;
                  const list = people.get(d) ?? [];
                  const off = away.get(d) ?? [];
                  const timeOf = new Map(list.map((p) => [p.staffId, p.time]));
                  const dayCrews = crews.of.get(d);
                  const rows = dayCrews ? crewRows(dayCrews) : [];
                  const on = d === date;
                  const dim = myDays && !myDays.has(d) ? 'opacity-[0.12] grayscale' : '';
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${fmtMd(d)} ${list.length ? `${list.length}명` : w.published ? '근무 없음' : '배포 전'}${off.length ? ` · 휴가 ${off.length}명` : ''}`}
                      onClick={() => onDate(d)}
                      className="flex min-h-[64px] min-w-0 flex-col items-center gap-1 py-2 hover:bg-accent sm:min-h-[128px] sm:items-start sm:px-2"
                    >
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-body tabular ${dim} ${on ? 'bg-foreground text-background' : d === today ? 'ring-1 ring-inset ring-foreground' : ''}`}>{Number(d.slice(8))}</span>
                      <span className="flex w-full flex-col pl-[2px] text-left text-caption sm:pl-0">
                        {rows.map(({ key, people: members }, gi) => (
                          <span key={key} data-crew-group className={`relative flex flex-col pl-[6px] sm:mt-0 sm:pl-0 ${gi > 0 ? 'mt-[3px]' : ''}`}>
                            <span aria-hidden className="absolute inset-y-[3px] left-0 w-[3px] rounded-full sm:hidden" style={{ background: crewGradient(key, 'to bottom') }} />
                            {members.map((p) => (
                            <span key={p.id} data-staff={p.id} className="flex h-[18px] items-center sm:gap-2" title={`${crews.name(p.id)}${partTime(p.id) ? ' · 파트타임' : ''} · ${CREW_LABEL[key]} ${timeOf.get(p.id) ?? ''}`}>
                              <span className={NAME}>{crews.name(p.id)}{partTime(p.id) && PT}</span>
                              <span className="hidden min-w-0 flex-1 items-center sm:flex"><MiniBar segments={p.segments} crew={key} from={FROM * 60} to={TO * 60} /></span>
                            </span>
                            ))}
                          </span>
                        ))}
                        {(elsewhere?.get(d) ?? []).map((s, i) => (
                          <span key={`else${i}`} data-staff={focus ?? undefined} className={`flex h-[18px] items-center ${list.length ? 'mt-[3px]' : ''}`} title={`${STORES.find((x) => x.id === s.store)?.short ?? s.store} ${fmtSegment(s)}`}>
                            <span className="min-w-0 overflow-hidden whitespace-nowrap rounded-full border border-dashed border-foreground px-[5px] leading-[16px]">{STORES.find((x) => x.id === s.store)?.short ?? s.store}</span>
                          </span>
                        ))}
                        {off.map((p, i) => (
                          <span key={`away${p.staffId}`} data-staff={p.staffId} className={`flex h-[18px] items-center pl-[6px] text-muted-foreground sm:gap-2 sm:pl-0 ${i === 0 && list.length ? 'mt-1' : ''}`} title={`${p.name} · 휴가`}>
                            <span className={NAME}>{p.name}{partTime(p.staffId) && PT}</span>
                            <span className="hidden sm:inline">휴가</span>
                          </span>
                        ))}
                        {!list.length && !off.length && !elsewhere?.get(d)?.length && !w.published && <span className="text-center text-muted-foreground sm:text-left">–</span>}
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
            <DayCrewBars weeks={weeks} store={store} date={date} focus={focus} />
          </section>
        </>
      )}
    </div>
  );
}

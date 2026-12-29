'use client';

import { fmtMd } from '@/lib/teaching/kst';
import { CREW_KEYS, CREW_LABEL, crewRows, type CrewKey, type DayCrews, type Seg } from '@/lib/schedule/crews';
import { DAY_KIND_LABEL, dayKind, fmtHour, storeHours } from '@/lib/schedule/hours';
import { fmtMin } from '@/lib/schedule/time';
import type { StoreId } from '@/lib/types';
import { crewGradient, gradient } from './crewColors';

// 시간대별 인원 — 사람마다 한 줄, 근무 시간을 막대로(2026-12-29 대표 결정 · 시안 C1).
// 조는 막대 색으로: 오픈 노랑 · 미들 초록 · 마감 남색(crewColors).
// 실제 보기에서는 계획보다 더 근무한 구간을 그 막대의 앞(일찍 출근) · 뒤(늦게 퇴근)에 빨강으로 잇는다(--tone-bad 8° 계열).
// 날짜마다 맨 윗줄에 시각(2026-12-29 대표 지시 — 동시 근무 인원수 대신. 아래로 내려가도 몇 시인지 보이게). 인원수는 칸에 마우스를 올리면 나온다. 책임자 없는 시간대는 그 시각 칸을 노랗게.
// 주말 · 공휴일(양재천은 금요일도)은 평일과 구분한다(2026-12-29 대표 선택 B안): 그날 윗선을 진하게, 날짜 아래 검은 꼬리표. store 를 주면 운영시간을 날짜 아래 적고 문 열기 전 · 닫은 뒤 시간대를 빗금 면으로 덮는다(운영시간을 정해 둔 지점만 — lib/schedule/hours).
const BAR: Record<CrewKey, string> = { open: crewGradient('open'), middle: crewGradient('middle'), close: crewGradient('close') };
const EXTRA = gradient('8 84% 84%', '8 80% 70%');
const DATE_W = 56; // '12/14(월)'에 딱 맞춘 폭
const CREW_W = 52;
const NAME_W = 64;
const CLOSED = 'repeating-linear-gradient(135deg, hsl(var(--foreground) / 0.16) 0 1px, transparent 1px 6px), hsl(var(--muted) / 0.6)';

export interface CrewBarsDay {
  d: string;
  crews: DayCrews;
  counts: number[]; // 시간 칸마다 인원수
  noLead: boolean[]; // 시간 칸마다 — 책임 태그 가진 사람이 없다
  extra?: Map<number, Seg[]>; // 사람별 계획보다 더 근무한 구간(실제 보기)
}

export default function CrewBars({ days, hours, nameOf, showExtra, store }: { days: CrewBarsDay[]; hours: number[]; nameOf: (id: number) => string; showExtra?: boolean; store?: StoreId }) {
  const from = hours[0] * 60;
  const span = hours.length * 60;
  const cell = 100 / hours.length;
  const place = (s: Seg) => ({ left: `${(Math.max(0, s.start - from) / span) * 100}%`, width: `${(Math.max(0, Math.min(from + span, s.end) - Math.max(from, s.start)) / span) * 100}%` });
  const total = (c: DayCrews) => new Set(CREW_KEYS.flatMap((k) => c[k].map((p) => p.id))).size;
  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: DATE_W + CREW_W + NAME_W + hours.length * 44 }}>
        <ul className="m-0 mb-2 flex list-none items-center gap-3 whitespace-nowrap p-0 text-caption text-muted-foreground" aria-label="조 범례">
            {CREW_KEYS.map((k) => (
              <li key={k} className="flex items-center gap-1">
                <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: BAR[k] }} />
                {CREW_LABEL[k]}
              </li>
            ))}
            {showExtra && (
              <li className="flex items-center gap-1">
                <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: EXTRA }} />
                더 근무
              </li>
            )}
        </ul>
        <div className="flex border-b border-foreground pb-1 text-caption tabular text-muted-foreground">
          <div style={{ width: DATE_W + CREW_W + NAME_W }} className="shrink-0" />
          <div className="relative h-[18px] flex-1">
            {hours.map((h, i) => (
              <span key={h} className="absolute" style={{ left: `${i * cell}%` }}>{h}</span>
            ))}
          </div>
        </div>
        {days.map(({ d, crews, counts, noLead, extra }) => {
          const n = total(crews);
          const kind = n > 0 ? dayKind(d, store) : null;
          const open = n > 0 && store ? storeHours(store, d) : null;
          // 시간 축(0~1)에서 문 여는 자리 · 닫는 자리 — 그 앞뒤가 닫은 시간
          const openAt = open ? Math.min(1, Math.max(0, (open[0] * 60 - from) / span)) : 0;
          const closedFrom = open ? Math.max(0, (open[1] * 60 - from) / span) : 1;
          return (
            <div key={d} className={`flex border-t py-2 ${kind ? 'border-foreground' : 'border-border'}`}>
              <div style={{ width: DATE_W }} className="shrink-0 whitespace-nowrap text-caption tabular">
                <span className={kind ? 'font-medium' : ''}>{fmtMd(d)}</span>
                {n > 0 && <div className="text-muted-foreground">{n}명</div>}
                {kind && <div className="mt-1"><span className="inline-flex h-[20px] items-center rounded-full bg-foreground px-2 text-background">{DAY_KIND_LABEL[kind]}</span></div>}
                {open && <div className={`mt-1 ${kind ? 'font-medium' : 'text-muted-foreground'}`}>{fmtHour(open[0])}–{fmtHour(open[1])}</div>}
              </div>
              {n > 0 && (
                <div className="relative flex-1">
                  {openAt > 0 && <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: CREW_W + NAME_W, width: `calc((100% - ${CREW_W + NAME_W}px) * ${openAt})`, background: CLOSED }} />}
                  {closedFrom < 1 && <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0" style={{ left: `calc(${CREW_W + NAME_W}px + (100% - ${CREW_W + NAME_W}px) * ${closedFrom})`, background: CLOSED }} />}
                  <div className="relative flex pb-1">
                    <div style={{ width: CREW_W + NAME_W }} className="shrink-0" />
                    <div className="flex flex-1">
                      {counts.map((c, i) => (
                        <div key={i} style={{ width: `${cell}%` }} className={`h-[18px] text-caption leading-[18px] tabular text-muted-foreground ${noLead[i] ? 'bg-tone-warn/45' : ''}`} title={`${hours[i]}시 ${c}명${noLead[i] ? ' · 책임자 없음' : ''}`}>
                          {hours[i]}
                        </div>
                      ))}
                    </div>
                  </div>
                  {crewRows(crews).map(({ key, count, people }) => (
                    <div key={key} className="relative flex">
                      <div style={{ width: CREW_W }} className="shrink-0 text-caption font-medium leading-[20px]">{CREW_LABEL[key]} {count}</div>
                      <div className="flex-1 pb-1">
                        {people.map((p) => (
                          <div key={p.id} data-staff={p.id} className="flex h-[20px] items-center">
                            <div style={{ width: NAME_W }} className="shrink-0 truncate text-caption leading-[20px]">{nameOf(p.id)}</div>
                            <div className="relative h-[10px] flex-1" style={{ backgroundImage: `repeating-linear-gradient(to right, hsl(var(--border)) 0 1px, transparent 1px ${cell}%)` }}>
                              {p.segments.map((s, i) => (
                                <div
                                  key={i}
                                  title={`${nameOf(p.id)} ${fmtMin(s.start)}–${fmtMin(s.end)}${key === 'open' && crews.close.includes(p) ? ' · 오픈 · 마감' : ''}`}
                                  className="absolute inset-y-0 rounded-full"
                                  style={{ background: BAR[key], ...place(s) }}
                                />
                              ))}
                              {(extra?.get(p.id) ?? []).map((s, i) => (
                                <div key={`x${i}`} title={`${nameOf(p.id)} 계획보다 더 근무 ${fmtMin(s.start)}–${fmtMin(s.end)}`} className="absolute inset-y-0 rounded-full" style={{ background: EXTRA, ...place(s) }} />
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

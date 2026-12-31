'use client';

import { fmtMd } from '@/lib/teaching/kst';
import { CREW_KEYS, CREW_LABEL, crewRows, type CrewKey, type DayCrews, type Seg } from '@/lib/schedule/crews';
import { DAY_KIND_LABEL, dayKind, storeHours } from '@/lib/schedule/hours';
import { fmtMin } from '@/lib/schedule/time';
import type { ElsewhereSpan } from '@/lib/schedule/month';
import { STORES, type StoreId } from '@/lib/types';
import { crewGradient, gradient } from './crewColors';

// 시간대별 인원 — 사람마다 한 줄, 근무 시간을 막대로(2026-12-29 대표 결정 · 시안 C1).
// 조는 막대 색으로: 오픈 노랑 · 미들 초록 · 마감 남색(crewColors).
// 실제 보기에서는 계획보다 더 근무한 구간을 그 막대의 앞(일찍 출근) · 뒤(늦게 퇴근)에 빨강으로 잇는다(--tone-bad 8° 계열).
// 날짜마다 맨 윗줄에 시각(2026-12-29 대표 지시 — 동시 근무 인원수 대신. 아래로 내려가도 몇 시인지 보이게). 인원수는 칸에 마우스를 올리면 나온다. 책임자 없는 시간대는 그 시각 칸을 노랗게.
// 주말 · 공휴일(양재천은 금요일도)은 평일과 구분한다(2026-12-29 대표 선택 B안): 그날 윗선을 진하게, 날짜 아래 검은 꼬리표. 공휴일 꼬리표만 옅은 빨강(2026-12-30 대표 지시 — --tone-bad, 글자는 검정). store 를 주면 문 열기 전 · 닫은 뒤 시간대를 빗금 면으로 덮는다(운영시간을 정해 둔 지점만 — lib/schedule/hours).
// 왼쪽 정리(2026-12-29 대표 결정 · 시안 2안): 날짜 칸 · 조 이름 칸을 없애고 날짜를 그날 시각 줄의 맨 왼쪽(이름 칸 자리)에 둔다 — 막대가 108px 왼쪽으로 당겨져 휴대폰에서 더 많은 시간대가 보인다.
// 같이 뺀 것: 그날 인원수(「2명」) · 운영시간 글자(「8–18:30」) · 조 이름과 인원(「오픈 1」). 조는 막대 색과 범례로, 운영시간은 빗금으로 남는다.
const BAR: Record<CrewKey, string> = { open: crewGradient('open'), middle: crewGradient('middle'), close: crewGradient('close') };
const EXTRA = gradient('8 84% 84%', '8 80% 70%');
const NAME_W = 64; // 이름 칸 — 날짜('12/14(월)')도 이 폭에 들어간다
// fit(일 보기 · 월 보기의 고른 날, 2026-12-30 대표 선택) — 하루뿐이라 가로로 밀지 않고 화면 폭에 맞춘다. 휴대폰은 시간 칸이 17px 안팎이라 시각 숫자를 한 칸 걸러 적는다.
// 파트타임(partTime 을 줄 때)은 이름 옆 회색 「PT」 — 줄을 따로 묶지 않는다(2026-12-30 대표 결정. 정규 → 파트타임 묶음은 더 복잡해 보여 같은 날 되돌림). 휴가자(day.away)는 근무자 아래 회색 이름 + 「휴가」. 일 · 주 · 월 보기가 같은 표기.
// 다른 지점 근무(day.elsewhere, 2026-12-31 대표 선택 · 두 지점 시안 2안) — 「내 스케줄」을 켠 두 지점 근무자의 다른 지점 근무를 점선 테두리 막대로 얹는다. 이름 칸에는 이름 대신 지점 이름. 줄에 me(내 직원 id)를 달아 흐리기 · 가리기에서 내 줄로 남는다.
const storeShort = (id: string) => STORES.find((s) => s.id === id)?.short ?? id;
const CLOSED = 'repeating-linear-gradient(135deg, hsl(var(--foreground) / 0.16) 0 1px, transparent 1px 6px), hsl(var(--muted) / 0.6)';

export interface CrewBarsDay {
  d: string;
  crews: DayCrews;
  counts: number[]; // 시간 칸마다 인원수
  noLead: boolean[]; // 시간 칸마다 — 책임 태그 가진 사람이 없다
  extra?: Map<number, Seg[]>; // 사람별 계획보다 더 근무한 구간(실제 보기)
  away?: { staffId: number; name: string }[]; // 그날 휴가자 — 근무자 아래 회색
  elsewhere?: ElsewhereSpan[]; // 내가 그날 다른 지점에서 하는 근무 — 점선 막대
}

export default function CrewBars({ days, hours, nameOf, showExtra, store, fit, partTime, me }: { days: CrewBarsDay[]; hours: number[]; nameOf: (id: number) => string; showExtra?: boolean; store?: StoreId; fit?: boolean; partTime?: (id: number) => boolean; me?: number | null }) {
  const from = hours[0] * 60;
  const span = hours.length * 60;
  const cell = 100 / hours.length;
  const place = (s: Seg) => ({ left: `${(Math.max(0, s.start - from) / span) * 100}%`, width: `${(Math.max(0, Math.min(from + span, s.end) - Math.max(from, s.start)) / span) * 100}%` });
  const thin = (i: number) => (fit && i % 2 ? 'hidden sm:inline' : ''); // 좁은 화면에서 숨길 시각 숫자
  const total = (c: DayCrews) => new Set(CREW_KEYS.flatMap((k) => c[k].map((p) => p.id))).size;
  return (
    <div className={fit ? undefined : 'overflow-x-auto'}>
      <div style={fit ? undefined : { minWidth: NAME_W + hours.length * 44 }}>
        <ul className="m-0 mb-2 flex list-none items-center gap-3 whitespace-nowrap p-0 text-caption text-muted-foreground" aria-label="조 범례">
            {CREW_KEYS.map((k) => (
              <li key={k} className="flex items-center gap-1">
                <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: BAR[k] }} />
                {CREW_LABEL[k]}
              </li>
            ))}
            <li>회색 이름 휴가</li>
            {days.some((d) => d.elsewhere?.length) && (
              <li className="flex items-center gap-1">
                <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full border border-dashed border-foreground" />
                다른 지점
              </li>
            )}
            {showExtra && (
              <li className="flex items-center gap-1">
                <span aria-hidden className="inline-block h-[10px] w-[18px] rounded-full" style={{ background: EXTRA }} />
                더 근무
              </li>
            )}
        </ul>
        <div className="flex border-b border-foreground pb-1 text-caption tabular text-muted-foreground">
          <div style={{ width: NAME_W }} className="shrink-0" />
          <div className="relative h-[18px] flex-1">
            {hours.map((h, i) => (
              <span key={h} className={`absolute ${thin(i)}`} style={{ left: `${i * cell}%` }}>{h}</span>
            ))}
          </div>
        </div>
        {days.map(({ d, crews, counts, noLead, extra, away, elsewhere }) => {
          const n = total(crews) + (elsewhere?.length ?? 0); // 다른 지점 근무만 있는 날도 시각 줄을 그린다
          const kind = n > 0 ? dayKind(d, store) : null;
          const open = n > 0 && store ? storeHours(store, d) : null;
          // 시간 축(0~1)에서 문 여는 자리 · 닫는 자리 — 그 앞뒤가 닫은 시간
          const openAt = open ? Math.min(1, Math.max(0, (open[0] * 60 - from) / span)) : 0;
          const closedFrom = open ? Math.max(0, (open[1] * 60 - from) / span) : 1;
          return (
            <div key={d} className={`border-t py-2 ${kind ? 'border-foreground' : 'border-border'}`}>
              {/* 근무가 없는 날은 날짜만 */}
              {n === 0 && <div className="whitespace-nowrap text-caption tabular">{fmtMd(d)}</div>}
              {n > 0 && (
                <div className="relative">
                  {openAt > 0 && <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: NAME_W, width: `calc((100% - ${NAME_W}px) * ${openAt})`, background: CLOSED }} />}
                  {closedFrom < 1 && <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0" style={{ left: `calc(${NAME_W}px + (100% - ${NAME_W}px) * ${closedFrom})`, background: CLOSED }} />}
                  <div className="relative flex pb-1">
                    {/* 날짜 — 시각 줄의 맨 왼쪽. 주말 · 공휴일은 아래에 꼬리표 */}
                    <div style={{ width: NAME_W }} className="shrink-0 whitespace-nowrap text-caption tabular leading-[18px]">
                      <span className="font-medium">{fmtMd(d)}</span>
                      {kind && <div className="mb-1 mt-0.5"><span className={`inline-flex h-[20px] items-center rounded-full px-2 ${kind === 'holiday' ? 'bg-tone-bad text-foreground' : 'bg-foreground text-background'}`}>{DAY_KIND_LABEL[kind]}</span></div>}
                    </div>
                    <div className="flex flex-1">
                      {counts.map((c, i) => (
                        <div key={i} style={{ width: `${cell}%` }} className={`h-[18px] text-caption leading-[18px] tabular text-muted-foreground ${noLead[i] ? 'bg-tone-warn/45' : ''}`} title={`${hours[i]}시 ${c}명${noLead[i] ? ' · 책임자 없음' : ''}`}>
                          <span className={thin(i)}>{hours[i]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {crewRows(crews).map(({ key, people }) => (
                    <div key={key} className="relative flex">
                      <div className="flex-1 pb-1">
                        {people.map((p) => (
                          <div key={p.id} data-staff={p.id} className="flex h-[20px] items-center">
                            <div style={{ width: NAME_W }} className="shrink-0 truncate text-caption leading-[20px]">{nameOf(p.id)}{partTime?.(p.id) && <span className="ml-1 text-muted-foreground">PT</span>}</div>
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
              {(elsewhere ?? []).map((s, i) => (
                <div key={`else${i}`} data-staff={me ?? undefined} className="flex h-[20px] items-center" title={`${storeShort(s.store)} ${fmtMin(s.start)}–${fmtMin(s.end)}`}>
                  <div style={{ width: NAME_W }} className="shrink-0 truncate text-caption leading-[20px] text-muted-foreground">{storeShort(s.store)}</div>
                  <div className="relative h-[10px] flex-1" style={{ backgroundImage: `repeating-linear-gradient(to right, hsl(var(--border)) 0 1px, transparent 1px ${cell}%)` }}>
                    <div className="absolute inset-y-0 rounded-full border border-dashed border-foreground" style={place(s)} />
                  </div>
                </div>
              ))}
              {(away ?? []).map((p) => (
                <div key={`away${p.staffId}`} data-staff={p.staffId} className="flex h-[20px] items-center text-caption leading-[20px] text-muted-foreground">
                  <div style={{ width: NAME_W }} className="shrink-0 truncate">{p.name}{partTime?.(p.staffId) && <span className="ml-1">PT</span>}</div>
                  <div>휴가</div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

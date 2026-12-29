'use client';

import { fmtMd } from '@/lib/teaching/kst';
import { CREW_KEYS, CREW_LABEL, crewRows, type CrewKey, type DayCrews, type Seg } from '@/lib/schedule/crews';
import { fmtMin } from '@/lib/schedule/time';

// 시간대별 인원 — 사람마다 한 줄, 근무 시간을 막대로(2026-12-29 대표 결정 · 시안 C1).
// 조는 막대 색으로: 오픈 노랑 · 미들 초록 · 마감 남색. 상태색(--tone-warn 42° · --tone-ok 158°)과 같은 계열의 옅은 면이고 글자는 늘 검정(디자인 시스템 D5-B).
// 실제 보기에서는 계획보다 더 근무한 구간을 그 막대의 앞(일찍 출근) · 뒤(늦게 퇴근)에 빨강으로 잇는다(--tone-bad 8° 계열).
// 날짜마다 맨 윗줄에 시간대별 인원수. 책임자 없는 시간대는 그 숫자 칸을 노랗게.
const grad = (from: string, to: string) => `linear-gradient(to right, hsl(${from}), hsl(${to}))`;
const BAR: Record<CrewKey, string> = {
  open: grad('42 86% 90%', '42 86% 74%'),
  middle: grad('158 48% 88%', '158 48% 68%'),
  close: grad('222 46% 86%', '222 46% 64%'),
};
const EXTRA = grad('8 84% 84%', '8 80% 70%');
const DATE_W = 56; // '12/14(월)'에 딱 맞춘 폭
const CREW_W = 52;
const NAME_W = 64;

export interface CrewBarsDay {
  d: string;
  crews: DayCrews;
  counts: number[]; // 시간 칸마다 인원수
  noLead: boolean[]; // 시간 칸마다 — 책임 태그 가진 사람이 없다
  extra?: Map<number, Seg[]>; // 사람별 계획보다 더 근무한 구간(실제 보기)
}

export default function CrewBars({ days, hours, nameOf, showExtra }: { days: CrewBarsDay[]; hours: number[]; nameOf: (id: number) => string; showExtra?: boolean }) {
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
          return (
            <div key={d} className="flex border-t border-border py-2">
              <div style={{ width: DATE_W }} className="shrink-0 whitespace-nowrap text-caption tabular">
                {fmtMd(d)}
                {n > 0 && <div className="text-muted-foreground">{n}명</div>}
              </div>
              {n > 0 && (
                <div className="flex-1">
                  <div className="flex pb-1">
                    <div style={{ width: CREW_W + NAME_W }} className="shrink-0" />
                    <div className="flex flex-1">
                      {counts.map((c, i) => (
                        <div key={i} style={{ width: `${cell}%` }} className={`h-[18px] text-caption leading-[18px] tabular text-muted-foreground ${noLead[i] ? 'bg-tone-warn/45' : ''}`} title={c ? `${hours[i]}시 ${c}명${noLead[i] ? ' · 책임자 없음' : ''}` : undefined}>
                          {c > 0 && c}
                        </div>
                      ))}
                    </div>
                  </div>
                  {crewRows(crews).map(({ key, count, people }) => (
                    <div key={key} className="flex">
                      <div style={{ width: CREW_W }} className="shrink-0 text-caption font-medium leading-[20px]">{CREW_LABEL[key]} {count}</div>
                      <div className="flex-1 pb-1">
                        {people.map((p) => (
                          <div key={p.id} className="flex h-[20px] items-center">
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

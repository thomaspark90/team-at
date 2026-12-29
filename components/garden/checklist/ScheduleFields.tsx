'use client';

import { useState } from 'react';
import { FREQUENCY, MONTH_WEEKS, upcoming, WEEK_ORDER, type Period } from '@/lib/checklist/period';
import type { ChecklistItem, ChecklistShift, ShiftType } from '@/lib/checklist/types';
import PillTabs from './PillTabs';
import TimeSelect from './TimeSelect';
import { WEEKDAYS } from './weekdays';

// 주간 · 월간 업무의 요일 · 조 · 시간 · 카테고리(2026-12-16 시안 B) — 달력 칸을 눌러 고른다. 이미 있는 업무 수가 보여 한 날에 몰리지 않게.
// 「마지막」은 다섯째 주가 아니라 그 달에 마지막으로 오는 그 요일이다 — 고르면 실제 날짜 세 개를 보여 준다.
export interface Schedule {
  weekday: number | null;
  monthWeek: number;
  shiftType: ShiftType;
  dueTime: string | null;
  section: string;
}
const NEW = '__new';
const on = 'bg-foreground text-background';
const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;

export default function ScheduleFields({ period, value: v, onChange, items, shifts, today }: { period: Period; value: Schedule; onChange: (p: Partial<Schedule>) => void; items: ChecklistItem[]; shifts: ChecklistShift[]; today: string }) {
  const own = items.filter((i) => i.active && i.frequency === FREQUENCY[period]); // 고치는 업무 자신은 빼고 받는다
  const count = (weekday: number, monthWeek?: number) => own.filter((i) => i.weekday === weekday && (monthWeek == null || (i.monthWeek ?? 1) === monthWeek)).length;
  const weekly = new Set(items.filter((i) => i.active && i.frequency === 'weekly').map((i) => i.weekday)); // 월간 달력에서 주간 업무가 있는 요일을 파랑으로, 월간 업무는 빨간 점
  const sections = Array.from(new Set([...items.filter((i) => i.shiftType === v.shiftType), ...items].filter((i) => i.active).map((i) => i.section)));
  const [typing, setTyping] = useState(sections.length === 0);
  const dates = v.weekday == null ? [] : upcoming(period, v.weekday, v.monthWeek, today);
  const row = 'flex min-h-12 short:min-h-10 items-center justify-between gap-4 text-body';

  return (
    <div className="mt-4 tablet:mt-3">
      <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
        {period === 'week' ? (
          '요일 · 작은 숫자는 이미 있는 주간 업무'
        ) : (
          <>
            몇째 무슨 요일
            <span aria-hidden className="ml-2 h-3 w-3 rounded-full bg-tone-info" />
            주간 업무
            <span aria-hidden className="ml-2 h-2 w-2 rounded-full bg-destructive" />
            월간 업무
          </>
        )}
      </span>
      {period === 'week' ? (
        <div role="group" aria-label="요일" className="mt-2 grid grid-cols-7">
          {WEEK_ORDER.map((d) => (
            <button key={d} type="button" aria-label={`${WEEKDAYS[d]}요일`} aria-pressed={v.weekday === d} onClick={() => onChange({ weekday: d })} className={`mx-auto flex h-14 w-11 short:h-12 flex-col items-center justify-center rounded-full text-body leading-tight ${v.weekday === d ? on : 'text-muted-foreground hover:text-foreground'}`}>
              {WEEKDAYS[d]}
              <span className="tabular text-caption leading-tight">{count(d)}</span>
            </button>
          ))}
        </div>
      ) : (
        <div role="group" aria-label="몇째 무슨 요일" className="mt-2 grid grid-cols-[3rem_repeat(7,1fr)] items-center text-center">
          <span />
          {WEEK_ORDER.map((d) => (
            <span key={d} className="pb-1 text-caption text-muted-foreground">
              {WEEKDAYS[d]}
            </span>
          ))}
          {MONTH_WEEKS.map((name, i) => [
            // 「마지막」은 넷째 다음 주가 아니라서 선으로 떼어 놓는다
            i === 4 && <span key="line" aria-hidden className="col-span-8 my-1 border-t border-border" />,
            <span key={name} className="text-left text-caption text-muted-foreground">
              {name}
            </span>,
            ...WEEK_ORDER.map((d) => {
              const picked = v.weekday === d && v.monthWeek === i + 1;
              const has = count(d, i + 1) > 0;
              return (
                <button key={`${name}${d}`} type="button" aria-label={`${name} ${WEEKDAYS[d]}요일`} aria-description={[weekly.has(d) && '주간 업무 있음', has && '월간 업무 있음'].filter(Boolean).join(', ') || undefined} aria-pressed={picked} onClick={() => onChange({ weekday: d, monthWeek: i + 1 })} className="flex h-10 items-center justify-center short:h-7">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-full text-caption short:h-[26px] short:w-[26px] ${picked ? on : weekly.has(d) ? 'bg-tone-info' : 'ring-1 ring-inset ring-border'}`}>{picked ? '✓' : has && <span className="h-2 w-2 rounded-full bg-destructive" />}</span>
                </button>
              );
            }),
          ])}
        </div>
      )}
      <p role="status" className="mt-3 text-caption short:mt-1 text-muted-foreground">
        {v.weekday == null ? (
          '요일을 골라 주세요.'
        ) : (
          <>
            <span className="text-foreground">
              {period === 'week' ? '매주' : `매월 ${MONTH_WEEKS[v.monthWeek - 1]}`} {WEEKDAYS[v.weekday]}요일
            </span>{' '}
            · {dates.map(md).join(', ')} …
          </>
        )}
      </p>
      <div className="mt-1">
        <div className={row}>
          조
          <PillTabs<ShiftType> ariaLabel="조" items={shifts.map((s) => ({ id: s.key, label: s.name }))} value={v.shiftType} onSelect={(shiftType) => onChange({ shiftType })} />
        </div>
        <div className={row}>
          시간 (선택)
          <TimeSelect label="시간" step={5} value={v.dueTime} onChange={(dueTime) => onChange({ dueTime })} className="h-10 px-1 text-right text-body" />
        </div>
        <div className={row}>
          카테고리
          {typing ? (
            <input aria-label="카테고리" className="h-10 w-40 border-b border-border bg-transparent text-right text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground" value={v.section} onChange={(e) => onChange({ section: e.target.value })} placeholder="이름" maxLength={120} autoComplete="off" />
          ) : (
            <select
              aria-label="카테고리"
              className="h-10 min-w-0 cursor-pointer appearance-none truncate bg-transparent px-1 text-right text-body outline-none"
              value={v.section}
              onChange={(e) => {
                if (e.target.value !== NEW) return onChange({ section: e.target.value });
                setTyping(true);
                onChange({ section: '' });
              }}
            >
              {!sections.includes(v.section) && <option value={v.section}>{v.section || '고르기'}</option>}
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
              <option value={NEW}>새 카테고리</option>
            </select>
          )}
        </div>
      </div>
    </div>
  );
}

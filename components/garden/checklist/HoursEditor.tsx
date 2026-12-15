'use client';

import { useState } from 'react';
import type { DayHours } from '@/lib/checklist/hours';
import { DAYS, PILL } from './RepeatPicker';
import { CELL, CELL_BODY, CELL_LABEL, type CellProps } from './settingCell';
import TimeSelect from './TimeSelect';

// 운영시간(2026-12-15) — 요일별 오픈 준비 · 영업 · 마감 종료와 정기 휴무. 요일을 여러 개 골라 한 번에 넣는다.
// 체크 기한을 따로 정하지 않은 요일은 마감 종료 30분 뒤가 기한이 된다.

const FIELDS = [
  { key: 'prep', label: '오픈 준비' },
  { key: 'open', label: '영업 시작' },
  { key: 'close', label: '영업 종료' },
  { key: 'wrap', label: '마감 종료' },
] as const;
const EMPTY: DayHours = { closed: false, prep: null, open: null, close: null, wrap: null };
const sameDay = (a: DayHours | null, b: DayHours | null) => JSON.stringify(a ?? EMPTY) === JSON.stringify(b ?? EMPTY);

/** 같은 시간끼리 묶는다 — 월요일부터, 떨어진 요일도 한 묶음 */
const groupsOf = (hours: (DayHours | null)[]) => {
  const out: { days: typeof DAYS; h: DayHours | null }[] = [];
  for (const d of DAYS) {
    const g = out.find((x) => sameDay(x.h, hours[d.weekday]));
    if (g) g.days.push(d);
    else out.push({ days: [d], h: hours[d.weekday] });
  }
  return out;
};

export default function HoursEditor({ hours, onSave, open, dim, onToggle }: { hours: (DayHours | null)[]; onSave: (weekdays: number[], h: DayHours) => Promise<boolean> } & CellProps) {
  const [days, setDays] = useState<number[]>([]);
  const [draft, setDraft] = useState<DayHours>(EMPTY);
  const [saving, setSaving] = useState(false);
  const groups = groupsOf(hours);
  // 이어진 요일이 셋 이상이면 「월~금」
  const name = (list: typeof DAYS) => {
    const at = list.map((d) => DAYS.indexOf(d));
    return list.length >= 3 && at[at.length - 1] - at[0] === list.length - 1 ? `${list[0].label}~${list[list.length - 1].label}` : list.map((d) => d.label).join('');
  };
  const pick = (list: number[], h: DayHours | null) => {
    setDays(list);
    setDraft(h ?? EMPTY);
  };
  const ready = days.length > 0 && (draft.closed || FIELDS.every((f) => draft[f.key]));

  return (
    <section className="contents">
      <button type="button" className={CELL(dim)} aria-expanded={open} onClick={onToggle}>
        <span className={CELL_LABEL(open)}>운영시간</span>
        <span className="mt-0.5 block text-body">
          {groups.map((g) => (
            <span key={name(g.days)} className="block">
              {name(g.days)} {!g.h ? '미정' : g.h.closed ? '휴무' : `${g.h.open}~${g.h.close}`}
            </span>
          ))}
        </span>
      </button>
      {open && (
        <div className={CELL_BODY}>
          <ul>
            {groups.map((g) => (
              <li key={name(g.days)}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-body" onClick={() => pick(g.days.map((d) => d.weekday), g.h)}>
                  <span className="shrink-0">{name(g.days)}</span>
                  <span className="tabular text-right text-caption text-muted-foreground">{!g.h ? '미정' : g.h.closed ? '휴무' : `준비 ${g.h.prep} · 영업 ${g.h.open}~${g.h.close} · 마감 ${g.h.wrap}`}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-2 border-t border-border pt-3">
            <div className="-ml-1 flex flex-wrap gap-0.5" role="group" aria-label="바꿀 요일">
              {DAYS.map((d) => {
                const on = days.includes(d.weekday);
                return (
                  <button
                    key={d.label}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${d.label}요일`}
                    className={`${PILL(on)} w-9`}
                    // 첫 요일을 고르면 그 요일의 지금 값에서 시작한다
                    onClick={() => (days.length === 0 ? pick([d.weekday], hours[d.weekday]) : setDays(on ? days.filter((x) => x !== d.weekday) : [...days, d.weekday]))}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
            {days.length > 0 && (
              <>
                {!draft.closed &&
                  FIELDS.map((f) => (
                    <div key={f.key} className="flex min-h-11 items-center justify-between text-body">
                      <span>{f.label}</span>
                      <TimeSelect label={f.label} value={draft[f.key]} onChange={(v) => setDraft((cur) => ({ ...cur, [f.key]: v }))} className="h-10 text-right text-body" />
                    </div>
                  ))}
                <button type="button" role="switch" aria-checked={draft.closed} className="flex min-h-11 w-full items-center justify-between text-left text-body" onClick={() => setDraft((cur) => ({ ...cur, closed: !cur.closed }))}>
                  <span>정기 휴무</span>
                  <span className={draft.closed ? '' : 'text-muted-foreground'}>{draft.closed ? '켜짐' : '꺼짐'}</span>
                </button>
                <div className="mt-1 flex justify-end gap-6 text-body">
                  <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" disabled={saving} onClick={() => setDays([])}>
                    취소
                  </button>
                  <button
                    type="button"
                    className="min-h-11 disabled:opacity-40"
                    disabled={saving || !ready}
                    onClick={async () => {
                      setSaving(true);
                      if (await onSave(days, draft)) setDays([]);
                      setSaving(false);
                    }}
                  >
                    저장
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

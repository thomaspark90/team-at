'use client';

import { useState } from 'react';
import { autoDeadline, type DayHours } from '@/lib/checklist/hours';
import { DAYS, PILL } from './RepeatPicker';
import TimeSelect from './TimeSelect';

// 운영시간(2026-12-15) — 요일별 오픈 준비 · 영업 · 마감 종료와 정기 휴무. 요일을 여러 개 골라 한 번에 넣는다.
// 체크 기한을 따로 정하지 않은 요일은 마감 종료 30분 뒤가 기한이 된다.
// 2026-12-15 대표 지시로 체크리스트 설정 → 가든 설정(/garden/settings)으로 옮겼다. 칸(cell)이 아니라 묶음 안에 펼쳐 둔 목록.

const FIELDS = [
  { key: 'prep', label: '오픈 준비' },
  { key: 'open', label: '영업 시작' },
  { key: 'close', label: '영업 종료' },
  { key: 'wrap', label: '마감 종료' },
] as const;
const EMPTY: DayHours = { closed: false, prep: null, open: null, close: null, wrap: null };
const sameDay = (a: DayHours | null, b: DayHours | null) => JSON.stringify(a ?? EMPTY) === JSON.stringify(b ?? EMPTY);

/** 같은 시간끼리 묶는다 — 월요일부터, 떨어진 요일도 한 묶음 */
export const groupsOf = (hours: (DayHours | null)[]) => {
  const out: { days: typeof DAYS; h: DayHours | null }[] = [];
  for (const d of DAYS) {
    const g = out.find((x) => sameDay(x.h, hours[d.weekday]));
    if (g) g.days.push(d);
    else out.push({ days: [d], h: hours[d.weekday] });
  }
  return out;
};

/** 이어진 요일이 셋 이상이면 「월~금」 */
export const daysName = (list: typeof DAYS) => {
  const at = list.map((d) => DAYS.indexOf(d));
  return list.length >= 3 && at[at.length - 1] - at[0] === list.length - 1 ? `${list[0].label}~${list[list.length - 1].label}` : list.map((d) => d.label).join('');
};

export default function HoursEditor({
  hours,
  deadlines,
  canEdit,
  onSave,
}: {
  hours: (DayHours | null)[];
  deadlines: (string | null)[]; // 실제로 적용되는 체크 기한(직접 정한 값이 먼저)
  canEdit: boolean;
  onSave: (weekdays: number[], h: DayHours) => Promise<boolean>;
}) {
  const [days, setDays] = useState<number[]>([]);
  const [draft, setDraft] = useState<DayHours>(EMPTY);
  const [saving, setSaving] = useState(false);
  const groups = groupsOf(hours);
  const pick = (list: number[], h: DayHours | null) => {
    setDays(list);
    setDraft(h ?? EMPTY);
  };
  const ready = days.length > 0 && (draft.closed || FIELDS.every((f) => draft[f.key]));
  // 묶음의 체크 기한 — 요일마다 다르면(직접 정한 요일이 섞이면) 생략
  const deadlineOfGroup = (g: (typeof groups)[number]) => {
    const set = new Set(g.days.map((d) => deadlines[d.weekday] ?? null));
    return set.size === 1 ? Array.from(set)[0] : null;
  };

  return (
    <div className="max-w-xl">
      <ul>
        {groups.map((g) => {
          const label = daysName(g.days);
          const editing = g.days.every((d) => days.includes(d.weekday)) && days.length === g.days.length;
          const limit = deadlineOfGroup(g);
          return (
            <li key={label}>
              <button
                type="button"
                disabled={!canEdit}
                aria-pressed={editing}
                className="-mx-3 grid min-h-12 w-[calc(100%+1.5rem)] grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-x-4 rounded-md px-3 py-3 text-left enabled:hover:bg-muted/40 aria-pressed:bg-muted/40 disabled:cursor-default"
                onClick={() => (editing ? setDays([]) : pick(g.days.map((d) => d.weekday), g.h))}
              >
                <span className="text-body">{label}</span>
                {!g.h ? (
                  <span className="text-body text-muted-foreground">미정</span>
                ) : g.h.closed ? (
                  <span className="text-body">
                    <span className="ta-tone-warn">정기 휴무</span>
                  </span>
                ) : (
                  <span className="min-w-0">
                    <span className="tabular block text-body">
                      {g.h.open} ~ {g.h.close}
                    </span>
                    <span className="tabular block text-caption text-muted-foreground">
                      준비 {g.h.prep} · 마감 종료 {g.h.wrap}
                      {limit && ` · 체크 기한 ${limit}${limit === autoDeadline(g.h) ? '' : ' (직접)'}`}
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {canEdit && (
        <div className="mt-4">
          <p className="ta-label mb-1">바꿀 요일</p>
          <div className="-ml-1 flex flex-wrap gap-0.5" role="group" aria-label="바꿀 요일">
            {DAYS.map((d) => {
              const on = days.includes(d.weekday);
              return (
                <button
                  key={d.label}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${d.label}요일`}
                  className={`${PILL(on)} w-10`}
                  // 첫 요일을 고르면 그 요일의 지금 값에서 시작한다
                  onClick={() => (days.length === 0 ? pick([d.weekday], hours[d.weekday]) : setDays(on ? days.filter((x) => x !== d.weekday) : [...days, d.weekday]))}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          {days.length > 0 && (
            <div className="mt-3">
              {!draft.closed &&
                FIELDS.map((f) => (
                  <label key={f.key} className="flex min-h-12 items-center justify-between text-body">
                    <span>{f.label}</span>
                    <TimeSelect label={f.label} value={draft[f.key]} onChange={(v) => setDraft((cur) => ({ ...cur, [f.key]: v }))} className="h-10 text-right text-body" />
                  </label>
                ))}
              <button
                type="button"
                role="switch"
                aria-checked={draft.closed}
                className="flex min-h-12 w-full items-center justify-between text-left text-body"
                onClick={() => setDraft((cur) => ({ ...cur, closed: !cur.closed }))}
              >
                <span>정기 휴무</span>
                <span className={draft.closed ? 'ta-tone-warn' : 'text-muted-foreground'}>{draft.closed ? '켜짐' : '꺼짐'}</span>
              </button>
              <div className="mt-3 flex items-center justify-end gap-3">
                <button type="button" className="min-h-10 px-3 text-body text-muted-foreground hover:text-foreground" disabled={saving} onClick={() => setDays([])}>
                  취소
                </button>
                <button
                  type="button"
                  className="ta-btn"
                  disabled={saving || !ready}
                  onClick={async () => {
                    setSaving(true);
                    if (await onSave(days, draft)) setDays([]);
                    setSaving(false);
                  }}
                >
                  {saving ? '저장 중…' : `${daysName(DAYS.filter((d) => days.includes(d.weekday)))} 저장`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

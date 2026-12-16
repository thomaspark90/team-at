'use client';

import { useRef, useState } from 'react';
import type { ChecklistItem, ChecklistShift, ShiftType } from '@/lib/checklist/types';
import { CloseButton } from '@/components/nav/CloseLink';
import { FREQUENCY, type Period } from '@/lib/checklist/period';
import PillTabs from './PillTabs';
import ScheduleFields, { type Schedule } from './ScheduleFields';
import TimeSelect from './TimeSelect';

// 카테고리 · 업무 입력 — 아래 시트(2026-12-11 시안 C1). 새 카테고리(오른쪽 위 +) · 업무 추가(카테고리 머리의 +) · 업무 수정(⋯)이 같이 쓴다.
// 작은 회색 라벨 아래 밑줄 입력. 카테고리는 입력칸 아래 알약으로 있는 것을 바로 고른다(2026-12-16 시안 B).
// 버튼은 아래에 반반 넓게(2026-12-16 버튼 시안 2) — 「다음 업무 추가」 테두리 알약 · 「저장」 검은 알약. 닫기는 제목 줄 오른쪽 위 ×, 바깥을 눌러도 닫힌다.
// 새로 넣을 때는 「다음 업무 추가」도 있다(2026-12-16) — 저장하고 시트를 연 채 카테고리만 남기고 비운다.
// schedule 을 주면(주간 · 월간을 쓰는 지점, 2026-12-16) 맨 위에서 오늘 · 주간 · 월간을 고르고, 주간 · 월간은 요일 · 조 · 시간을 정한다(ScheduleFields).
// 가로 태블릿(2026-12-16) — 제목 · 종류 · 버튼을 맨 위 한 줄에 고정하고 아래를 두 칸으로 편다. 키보드가 떠도 저장이 보인다.
// 주지 않으면 매일 업무만 — 반복은 업무 줄의 「⋯」 시트에서 고른다.

export type Kind = 'today' | Period;
const KIND_LABEL: Record<Kind, string> = { today: '오늘', week: '주간', month: '월간' };
export interface ScheduleSetup {
  kinds: Kind[];
  initial: Kind;
  shifts: ChecklistShift[];
  shiftType: ShiftType; // 처음 고른 조
  items: ChecklistItem[]; // 그 지점 업무 — 카테고리 목록과 날마다 몇 개인지
  today: string;
}
export type ItemBody = { section: string; label: string; detail: string; dueTime: string | null; photoRequired?: boolean; shiftType?: ShiftType; frequency?: 'weekly' | 'monthly'; weekday?: number | null; monthWeek?: number };

const FIELD = 'h-10 w-full border-b border-border bg-transparent text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground';

export default function ItemForm({
  item,
  defaultSection = '',
  sections,
  onSave,
  schedule,
  onRemove,
  onCancel,
}: {
  item?: ChecklistItem;
  defaultSection?: string;
  sections: string[];
  onSave: (body: ItemBody, keepOpen?: boolean) => Promise<boolean>;
  schedule?: ScheduleSetup;
  onRemove?: () => void;
  onCancel: () => void;
}) {
  const [section, setSection] = useState(item?.section ?? defaultSection);
  const [label, setLabel] = useState(item?.label ?? '');
  const [detail, setDetail] = useState(item?.detail ?? '');
  const [dueTime, setDueTime] = useState<string | null>(item?.dueTime ?? null);
  const [photoRequired, setPhotoRequired] = useState(item?.photoRequired ?? false);
  const [kind, setKind] = useState<Kind>(schedule?.initial ?? 'today');
  const [when, setWhen] = useState<Omit<Schedule, 'dueTime' | 'section'>>({ weekday: item?.weekday ?? null, monthWeek: item?.monthWeek ?? 1, shiftType: item?.shiftType ?? schedule?.shiftType ?? 'open' });
  const [saving, setSaving] = useState(false);

  const [savedLabel, setSavedLabel] = useState<string | null>(null); // 「다음 업무 추가」로 방금 저장한 업무
  const [failed, setFailed] = useState(false);
  const labelRef = useRef<HTMLInputElement>(null);

  const title = item ? '업무 수정' : '업무 추가';
  const choices = Array.from(new Set(sections)); // 같은 카테고리가 떨어져 있으면 두 번 올 수 있다
  const pickSection = (s: string) => {
    setSection(s);
    if (!label) labelRef.current?.focus();
  };

  const send = (keepOpen: boolean) =>
    onSave({ section, label, detail, dueTime, ...(item && !schedule ? {} : { photoRequired }), ...(kind === 'today' ? {} : { ...when, frequency: FREQUENCY[kind] }) }, keepOpen);
  const ready = !!label.trim() && !!section.trim() && (kind === 'today' || when.weekday != null);

  const save = async () => {
    setSaving(true);
    const ok = await send(false);
    setSaving(false);
    setFailed(!ok);
  };

  const saveNext = async () => {
    setSaving(true);
    const ok = await send(true);
    setSaving(false);
    setFailed(!ok);
    if (!ok) return;
    setSavedLabel(label.trim());
    setLabel('');
    setDetail('');
    setDueTime(null);
    setPhotoRequired(false);
    labelRef.current?.focus();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onCancel} />
      <form
        className="relative flex max-h-[90dvh] w-full max-w-[520px] flex-col rounded-t-sheet bg-background pt-3 shadow-float sm:mb-6 sm:rounded-sheet short:mb-0 short:max-h-[calc(100dvh-8px)] short:rounded-b-none short:sm:mb-2 short:sm:max-h-[calc(100dvh-16px)] short:sm:rounded-sheet short:pt-1 tablet:max-w-[1040px] tablet:flex-row tablet:flex-wrap tablet:items-center tablet:pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 shrink-0 rounded-full bg-border short:hidden tablet:hidden" />
        <div className="flex shrink-0 items-center justify-between px-6 tablet:contents">
          <h3 className="text-title tablet:pl-6">{title}</h3>
          <span className="-mr-3 tablet:order-3 tablet:mr-3">
            <CloseButton onClick={onCancel} label="닫기" />
          </span>
        </div>
        {schedule && (
          <div className="mt-4 shrink-0 px-6 short:mt-1 tablet:mt-0 tablet:px-4">
            <PillTabs<Kind> ariaLabel="업무 종류" items={schedule.kinds.map((id) => ({ id, label: KIND_LABEL[id] }))} value={kind} onSelect={setKind} />
          </div>
        )}
        {/* 휴대폰은 위에서 아래로 한 줄, 가로 태블릿은 왼쪽에 업무 · 방법, 오른쪽에 카테고리 · 일정 */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-2 tablet:order-4 tablet:grid tablet:max-h-[calc(90dvh-5rem)] tablet:basis-full tablet:grid-cols-2 tablet:grid-rows-[auto_auto_1fr] tablet:gap-x-10 tablet:pb-5 short:tablet:max-h-[calc(100dvh-5rem)] short:tablet:pb-2">
          <div className="tablet:col-start-2 tablet:row-span-3 tablet:row-start-1 tablet:empty:hidden">
            {kind === 'today' && (
            <>
            <label className="mt-4 block tablet:mt-3">
              <span className="block text-caption text-muted-foreground">카테고리</span>
              <input className={FIELD} value={section} onChange={(e) => setSection(e.target.value)} placeholder="이름" maxLength={120} autoComplete="off" autoFocus={!item && choices.length === 0} />
            </label>
            {choices.length > 0 && (
              <div role="group" aria-label="있는 카테고리에서 고르기" className="-ml-1 mt-2 flex flex-wrap gap-0.5">
                {choices.map((s) => {
                  const on = s === section.trim();
                  return (
                    <button key={s} type="button" aria-pressed={on} onClick={() => pickSection(s)} className={`min-h-9 max-w-full rounded-full px-4 text-left text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                      {s}
                    </button>
                  );
                })}
              </div>
            )}
            </>
            )}
          </div>
          <div className="tablet:col-start-1 tablet:row-start-1">
            <label className="mt-3 block">
              <span className="block text-caption text-muted-foreground">업무</span>
              <input ref={labelRef} className={FIELD} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="업무" maxLength={120} autoFocus={!!item || !!defaultSection || kind !== 'today'} />
            </label>
          </div>
          <div className={kind === 'today' ? 'tablet:col-start-1 tablet:row-start-2' : 'tablet:col-start-2 tablet:row-span-3 tablet:row-start-1'}>
            {schedule && kind !== 'today' && (
              <ScheduleFields
                key={kind}
                period={kind}
                value={{ ...when, dueTime, section }}
                onChange={({ dueTime: time, section: name, ...rest }) => {
                  if (time !== undefined) setDueTime(time);
                  if (name !== undefined) setSection(name);
                  if (Object.keys(rest).length) setWhen((w) => ({ ...w, ...rest }));
                }}
                items={schedule.items.filter((i) => i.id !== item?.id)}
                shifts={schedule.shifts}
                today={schedule.today}
              />
            )}
            {kind === 'today' && (
              <label className="mt-3 block">
                <span className="block text-caption text-muted-foreground">시간 (선택 · 5분 단위)</span>
                <TimeSelect label="시간" step={5} value={dueTime} onChange={setDueTime} className={`${FIELD} text-body`} />
              </label>
            )}
          </div>
          <div className="tablet:col-start-1 tablet:row-start-3">
            <label className="mt-3 block">
              <span className="block text-caption text-muted-foreground">하는 방법 (선택)</span>
              <textarea className="min-h-24 w-full short:min-h-16 resize-y border-b border-border bg-transparent py-2 text-body outline-none focus:border-foreground" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} />
            </label>
            {(!item || schedule) && (
              <button type="button" role="switch" aria-checked={photoRequired} onClick={() => setPhotoRequired((v) => !v)} className="mt-4 flex min-h-11 w-full items-center justify-between text-body">
                사진 필수
                <span aria-hidden className={`relative h-6 w-10 rounded-full transition-colors ${photoRequired ? 'bg-foreground' : 'bg-border'}`}>
                  <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-background transition-[left] ${photoRequired ? 'left-[19px]' : 'left-[3px]'}`} />
                </span>
              </button>
            )}
            {(failed || savedLabel !== null) && (
              <p role="status" className="mt-3 text-caption text-muted-foreground">
                {failed ? '저장하지 못했습니다. 입력한 내용과 연결을 확인해 주세요.' : `'${savedLabel}' 업무를 저장했습니다.`}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-2 px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 short:pb-2 short:pt-2 tablet:order-2 tablet:ml-auto tablet:px-2 tablet:py-2">
          {!item && (
            <button type="button" className="ta-btn h-12 flex-1 whitespace-nowrap short:h-11 tablet:flex-none tablet:px-6" onClick={saveNext} disabled={saving || !ready}>
              다음 업무 추가
            </button>
          )}
          {item && onRemove && (
            <button type="button" className="ta-btn h-12 flex-1 whitespace-nowrap short:h-11 tablet:flex-none tablet:px-6" onClick={onRemove} disabled={saving}>
              삭제
            </button>
          )}
          <button type="submit" className="ta-btn-primary h-12 flex-1 whitespace-nowrap short:h-11 tablet:flex-none tablet:px-6" disabled={saving || !ready}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

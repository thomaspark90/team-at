'use client';

import { useState } from 'react';
import type { ChecklistItem } from '@/lib/checklist/types';
import TimeSelect from './TimeSelect';

// 카테고리 · 업무 입력 — 아래 시트(2026-12-11 시안 C1). 새 카테고리(오른쪽 위 +) · 업무 추가(카테고리 머리의 +) · 업무 수정(⋯)이 같이 쓴다.
// 작은 회색 라벨 아래 밑줄 입력, 오른쪽 아래 글자 「취소」 「저장」. 바깥을 눌러도 닫힌다.
// 반복(매일 · 매주 · 매월)은 여기서 고르지 않고 업무 줄의 「⋯」 시트에서만 고른다. 새 업무는 매일로 만들어진다.

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const FIELD = 'h-10 w-full border-b border-border bg-transparent text-body outline-none placeholder:text-muted-foreground/60 focus:border-foreground';

export default function ItemForm({
  item,
  defaultSection = '',
  sections,
  onSave,
  onCancel,
}: {
  item?: ChecklistItem;
  defaultSection?: string;
  sections: string[];
  onSave: (body: { section: string; label: string; detail: string; dueTime: string | null; photoRequired?: boolean }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [section, setSection] = useState(item?.section ?? defaultSection);
  const [label, setLabel] = useState(item?.label ?? '');
  const [detail, setDetail] = useState(item?.detail ?? '');
  const [dueTime, setDueTime] = useState<string | null>(item?.dueTime ?? null);
  const [photoRequired, setPhotoRequired] = useState(false);
  const [saving, setSaving] = useState(false);

  const fresh = !item && !defaultSection; // 새 카테고리
  const title = item ? '업무 수정' : fresh ? '새 카테고리' : '업무 추가';

  const save = async () => {
    setSaving(true);
    await onSave({ section, label, detail, dueTime, ...(item ? {} : { photoRequired }) });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onCancel} />
      <form
        className="relative w-full max-w-[520px] rounded-t-sheet bg-background shadow-float px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 sm:mb-6 sm:rounded-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-border" />
        <h3 className="text-title">{title}</h3>
        <label className="mt-4 block">
          <span className="block text-caption text-muted-foreground">카테고리</span>
          <input className={FIELD} list="checklist-sections" value={section} onChange={(e) => setSection(e.target.value)} placeholder="이름" maxLength={120} autoFocus={fresh} />
        </label>
        <datalist id="checklist-sections">
          {sections.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <label className="mt-3 block">
          <span className="block text-caption text-muted-foreground">{fresh ? '첫 업무' : '업무'}</span>
          <input className={FIELD} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="업무" maxLength={120} autoFocus={!fresh} />
        </label>
        <label className="mt-3 block">
          <span className="block text-caption text-muted-foreground">시간 (선택 · 10분 단위)</span>
          <TimeSelect label="시간" value={dueTime} onChange={setDueTime} className={`${FIELD} text-body`} />
        </label>
        <label className="mt-3 block">
          <span className="block text-caption text-muted-foreground">하는 방법 (선택)</span>
          <textarea className="min-h-24 w-full resize-y border-b border-border bg-transparent py-2 text-body outline-none focus:border-foreground" value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} />
        </label>
        {!item && (
          <button type="button" role="switch" aria-checked={photoRequired} onClick={() => setPhotoRequired((v) => !v)} className="mt-4 flex min-h-11 w-full items-center justify-between text-body">
            사진 필수
            <span aria-hidden className={`relative h-6 w-10 rounded-full transition-colors ${photoRequired ? 'bg-foreground' : 'bg-border'}`}>
              <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-background transition-[left] ${photoRequired ? 'left-[19px]' : 'left-[3px]'}`} />
            </span>
          </button>
        )}
        <div className="mt-3 flex justify-end gap-6 text-body">
          <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" onClick={onCancel} disabled={saving}>
            취소
          </button>
          <button type="submit" className="min-h-11 disabled:opacity-40" disabled={saving}>
            저장
          </button>
        </div>
      </form>
    </div>
  );
}

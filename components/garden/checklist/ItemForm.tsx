'use client';

import { useState } from 'react';
import type { ChecklistItem } from '@/lib/checklist/types';

// 항목 추가·수정 입력 — 항목 관리 화면 전용. 구역 · 이름 · 설명만 받는다.
// 반복(매일 · 매주 · 매월)은 여기서 고르지 않고 항목 줄의 「⋯」 시트에서만 고른다(2026-12-11). 새 항목은 매일로 만들어진다.

export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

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
  onSave: (body: { section: string; label: string; detail: string; photoRequired?: boolean }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [section, setSection] = useState(item?.section ?? defaultSection);
  const [label, setLabel] = useState(item?.label ?? '');
  const [detail, setDetail] = useState(item?.detail ?? '');
  const [photoRequired, setPhotoRequired] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    await onSave({ section, label, detail, ...(item ? {} : { photoRequired }) });
    setSaving(false);
  };

  return (
    <form
      className="grid gap-2 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <input className="ta-input" aria-label="구역" list="checklist-sections" value={section} onChange={(e) => setSection(e.target.value)} placeholder="구역" maxLength={120} />
      <datalist id="checklist-sections">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <input className="ta-input" aria-label="항목 이름" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="항목 이름" maxLength={120} autoFocus={!item} />
      <input className="ta-input sm:col-span-2" aria-label="세부 설명" value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="세부 설명(선택)" maxLength={200} />
      {!item && (
        <label className="flex min-h-9 items-center gap-2 text-body sm:col-span-2">
          <input type="checkbox" checked={photoRequired} onChange={(e) => setPhotoRequired(e.target.checked)} />
          사진 필수
        </label>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="ta-btn-primary" disabled={saving}>
          저장
        </button>
        <button type="button" className="ta-btn" onClick={onCancel} disabled={saving}>
          취소
        </button>
      </div>
    </form>
  );
}

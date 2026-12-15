'use client';

import { useEffect } from 'react';
import type { ChecklistItem } from '@/lib/checklist/types';
import RepeatPicker, { DAYS, WEEKS } from './RepeatPicker';

// 항목 설정 시트(2026-12-11 시안 C) — 설정 화면 항목 줄의 「⋯」을 누르면 아래에서 올라온다.
// 줄에는 이름과 하는 날만 남기고, 하는 날 · 사진 필수 · 수정 · 보관 · 삭제를 여기로 모았다. 누르는 즉시 저장.
// 반복 고르기는 RepeatPicker.

export default function ItemSheet({
  item,
  onPatch,
  onEdit,
  onArchive,
  onRemove,
  onClose,
}: {
  item: ChecklistItem;
  onPatch: (body: Record<string, unknown>) => void;
  onEdit: () => void;
  onArchive: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const day = DAYS.find((d) => d.weekday === item.weekday)?.label ?? '월';
  const week = item.monthWeek ?? 1;
  const summary = item.frequency === 'daily' ? '매일 나옵니다' : item.frequency === 'weekly' ? `매주 ${day}요일에 나옵니다` : `매월 ${WEEKS[week - 1]} ${day}요일에 나옵니다`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={`${item.label} 설정`}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-[520px] rounded-t-sheet bg-background shadow-float px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 sm:mb-6 sm:rounded-sheet">
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-border" />
        <h3 className="text-body">{item.label}</h3>
        <p className="mt-0.5 text-caption text-muted-foreground">{summary}</p>
        <RepeatPicker value={item} onChange={onPatch} />
        <button type="button" role="switch" aria-checked={item.photoRequired} onClick={() => onPatch({ photoRequired: !item.photoRequired })} className="mt-5 flex min-h-11 w-full items-center justify-between text-body">
          사진 필수
          <span aria-hidden className={`relative h-6 w-10 rounded-full transition-colors ${item.photoRequired ? 'bg-foreground' : 'bg-border'}`}>
            <span className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-background transition-[left] ${item.photoRequired ? 'left-[19px]' : 'left-[3px]'}`} />
          </span>
        </button>
        <div className="mt-2 flex gap-6 text-body text-muted-foreground">
          <button type="button" className="min-h-11 hover:text-foreground" onClick={onEdit}>
            이름 · 설명 수정
          </button>
          <button type="button" className="min-h-11 hover:text-foreground" onClick={onArchive} title="체크리스트에서 빼고 보관함에 둡니다">
            보관
          </button>
          <button type="button" className="min-h-11 hover:text-foreground" onClick={onRemove}>
            삭제
          </button>
        </div>
      </div>
    </div>
  );
}

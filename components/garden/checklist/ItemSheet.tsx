'use client';

import { useEffect } from 'react';
import type { ChecklistItem } from '@/lib/checklist/types';

// 항목 설정 시트(2026-12-11 시안 C) — 설정 화면 항목 줄의 「⋯」을 누르면 아래에서 올라온다.
// 줄에는 이름과 하는 날만 남기고, 하는 날 · 사진 필수 · 수정 · 보관 · 삭제를 여기로 모았다. 누르는 즉시 저장.
// 하는 날은 「매일」 또는 요일 하나(매주 그 요일). weekday 는 0=일.

const DAYS: { label: string; weekday: number | null }[] = [
  { label: '매일', weekday: null },
  { label: '월', weekday: 1 },
  { label: '화', weekday: 2 },
  { label: '수', weekday: 3 },
  { label: '목', weekday: 4 },
  { label: '금', weekday: 5 },
  { label: '토', weekday: 6 },
  { label: '일', weekday: 0 },
];

export default function ItemSheet({
  item,
  note,
  onPatch,
  onEdit,
  onArchive,
  onRemove,
  onClose,
}: {
  item: ChecklistItem;
  note?: string | null; // 지금 값이 위 선택지에 없을 때(매월 첫 ○요일) 알려 주는 한 줄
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

  const isOn = (d: (typeof DAYS)[number]) => (d.weekday === null ? item.frequency === 'daily' : item.frequency === 'weekly' && item.weekday === d.weekday);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={`${item.label} 설정`}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative w-full max-w-[520px] rounded-t-[26px] bg-background px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 sm:mb-6 sm:rounded-[26px]">
        <div aria-hidden className="mx-auto mb-4 h-1 w-9 rounded-full bg-border" />
        <h3 className="text-body">{item.label}</h3>
        <div className="-ml-1 mt-4 flex flex-wrap gap-0.5">
          {DAYS.map((d) => {
            const on = isOn(d);
            return (
              <button
                key={d.label}
                type="button"
                aria-pressed={on}
                onClick={() => !on && onPatch(d.weekday === null ? { frequency: 'daily' } : { frequency: 'weekly', weekday: d.weekday })}
                className={`h-9 rounded-full text-body ${d.weekday === null ? 'px-4' : 'w-9'} ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {d.label}
              </button>
            );
          })}
        </div>
        {note && <p className="mt-2 text-caption text-muted-foreground">{note}</p>}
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

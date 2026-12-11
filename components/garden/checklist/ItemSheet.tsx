'use client';

import { useEffect } from 'react';
import type { ChecklistItem, Frequency } from '@/lib/checklist/types';

// 항목 설정 시트(2026-12-11 시안 C) — 설정 화면 항목 줄의 「⋯」을 누르면 아래에서 올라온다.
// 줄에는 이름과 하는 날만 남기고, 하는 날 · 사진 필수 · 수정 · 보관 · 삭제를 여기로 모았다. 누르는 즉시 저장.
// 반복(시안 A · 두 단계 알약): 첫 줄 매일 · 매주 · 매월, 매주 · 매월이면 둘째 줄에 요일 하나. 매월이면 그 사이에 몇째 주(첫째~넷째 · 마지막) 줄. weekday 는 0=일.

const MODES: { id: Frequency; label: string }[] = [
  { id: 'daily', label: '매일' },
  { id: 'weekly', label: '매주' },
  { id: 'monthly', label: '매월' },
];
const DAYS = [
  { label: '월', weekday: 1 },
  { label: '화', weekday: 2 },
  { label: '수', weekday: 3 },
  { label: '목', weekday: 4 },
  { label: '금', weekday: 5 },
  { label: '토', weekday: 6 },
  { label: '일', weekday: 0 },
];
const WEEKS = ['첫째', '둘째', '셋째', '넷째', '마지막'];
const PILL = (on: boolean) => `h-9 rounded-full text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`;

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
        <div className="-ml-1 mt-4 flex flex-wrap gap-0.5">
          {MODES.map((m) => {
            const on = item.frequency === m.id;
            return (
              <button key={m.id} type="button" aria-pressed={on} className={`${PILL(on)} px-4`} onClick={() => !on && onPatch(m.id === 'daily' ? { frequency: 'daily' } : { frequency: m.id, weekday: item.weekday ?? 1 })}>
                {m.label}
              </button>
            );
          })}
        </div>
        {item.frequency === 'monthly' && (
          <div className="-ml-1 mt-2 flex flex-wrap gap-0.5">
            {WEEKS.map((w, n) => {
              const on = week === n + 1;
              return (
                <button key={w} type="button" aria-pressed={on} className={`${PILL(on)} px-3.5`} onClick={() => !on && onPatch({ frequency: 'monthly', weekday: item.weekday ?? 1, monthWeek: n + 1 })}>
                  {w}
                </button>
              );
            })}
          </div>
        )}
        {item.frequency !== 'daily' && (
          <div className="-ml-1 mt-2 flex flex-wrap gap-0.5">
            {DAYS.map((d) => {
              const on = item.weekday === d.weekday;
              return (
                <button key={d.label} type="button" aria-pressed={on} aria-label={`${d.label}요일`} className={`${PILL(on)} w-9`} onClick={() => !on && onPatch({ frequency: item.frequency, weekday: d.weekday })}>
                  {d.label}
                </button>
              );
            })}
          </div>
        )}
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

'use client';

import Dock from '@/components/ui/Dock';

// 하단에 항상 떠 있는 「오늘 · 주간 · 월간」(2026-12-16 대표 결정) — 흰 칸이 지금 보는 목록, 숫자는 한 일 / 전체, 다 하면 민트 점.
// 화면의 주 행동(제출)은 오늘 업무를 다 했을 때만 이 바 위에 떠오른다 — onSlot 으로 넘긴 자리에 ChecklistCardView 가 그린다.

export type BoardTab = 'today' | 'week' | 'month';
export interface BarCount {
  done: number;
  total: number;
}
const LABEL: Record<BoardTab, string> = { today: '오늘', week: '주간', month: '월간' };
const TABS: BoardTab[] = ['today', 'week', 'month'];

export default function PeriodBar({ value, counts, onSelect, onSlot }: { value: BoardTab; counts: Record<BoardTab, BarCount | null>; onSelect: (t: BoardTab) => void; onSlot: (el: HTMLElement | null) => void }) {
  return (
    <Dock>
      <div className="flex flex-col items-center">
        <div ref={onSlot} className="[&:not(:empty)]:mb-2.5" />
        <div role="tablist" aria-label="체크리스트 기간" className="flex h-14 items-center gap-0.5 rounded-full bg-primary p-1 text-primary-foreground shadow-float">
          {TABS.map((id) => {
            const on = id === value;
            const c = counts[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => onSelect(id)}
                className={`flex h-12 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-body transition-colors ${on ? 'bg-background text-foreground' : 'text-primary-foreground/70 hover:text-primary-foreground'}`}
              >
                {LABEL[id]}
                {c && c.total > 0 && (
                  <span className="tabular">
                    {c.done}/{c.total}
                  </span>
                )}
                {c && c.total > 0 && c.done === c.total && <span role="img" aria-label="모두 완료" className="h-2 w-2 rounded-full bg-tone-ok" />}
              </button>
            );
          })}
        </div>
      </div>
    </Dock>
  );
}

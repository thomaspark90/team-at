'use client';

// 알약 탭 — 글자만 늘어놓고 고른 것에 가는 테두리. 체크 화면 머리 카드의 조 선택과 같은 모양(2026-12-11).
export default function PillTabs<T extends string>({ items, value, onSelect, ariaLabel }: { items: { id: T; label: string }[]; value: T; onSelect: (id: T) => void; ariaLabel: string }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="-ml-1 flex items-center gap-0.5">
      {items.map((s) => {
        const on = s.id === value;
        return (
          <button key={s.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(s.id)} className={`h-9 rounded-full px-4 text-body ${on ? 'text-foreground ring-1 ring-inset ring-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

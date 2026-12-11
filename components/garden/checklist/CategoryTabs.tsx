'use client';

// 체크리스트 카드 헤더의 카테고리 탭(2026-12-11) — '일반 (50%) / 청소 (20%) / 기타 (0%)'.
// 누르면 그 카테고리 항목만 보인다. 좌우로 밀어도 넘어간다(useSwipe — 카드가 목록에 건다).

export interface CategoryTab {
  id: number;
  name: string;
  total: number;
  finished: number;
  pct: number;
}

export default function CategoryTabs({ tabs, value, onChange }: { tabs: CategoryTab[]; value: number | null; onChange: (id: number) => void }) {
  return (
    <div role="tablist" aria-label="카테고리" className="-mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            title={`${t.finished} / ${t.total}`}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-md px-4 text-body ${on ? 'bg-foreground text-background' : 'text-muted-foreground shadow-inset'}`}
            onClick={() => onChange(t.id)}
          >
            {t.name} <span className={on ? 'opacity-80' : t.pct === 100 ? 'text-emerald-600' : ''}>({t.pct}%)</span>
          </button>
        );
      })}
    </div>
  );
}

'use client';

// 체크리스트 카드 헤더의 카테고리 탭(2026-12-11) — '일반 (50%) / 청소 (20%) / 기타 (0%)'.
// 모양은 밑줄 탭(필터커피 아카이브 국가 탭과 같은 fc-index-tab). 누르면 그 카테고리 항목만 보인다. 좌우로 밀어도 넘어간다(useSwipe — 카드가 목록에 건다).

export interface CategoryTab {
  id: number;
  name: string;
  total: number;
  finished: number;
  pct: number;
}

export default function CategoryTabs({ tabs, value, onChange }: { tabs: CategoryTab[]; value: number | null; onChange: (id: number) => void }) {
  return (
    <div role="tablist" aria-label="카테고리" className="mt-4 flex gap-5 overflow-x-auto whitespace-nowrap border-b border-border">
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            title={`${t.finished} / ${t.total}`}
            className={`fc-index-tab -mb-px min-h-11 text-body ${on ? 'on text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => onChange(t.id)}
          >
            {t.name} <span className={`text-caption ${t.pct === 100 ? 'text-emerald-600' : 'text-muted-foreground'}`}>({t.pct}%)</span>
          </button>
        );
      })}
    </div>
  );
}

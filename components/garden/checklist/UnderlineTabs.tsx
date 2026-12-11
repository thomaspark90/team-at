'use client';

// 밑줄 탭(2026-12-11, 시안 A) — 트랙·칩 없이 글자만, 고른 것에 밑줄. 필터커피 아카이브의 국가 탭(fc-index-tab)과 같은 모양을 쓴다.
// 체크리스트 현황의 지점 · 조 · 기간 전환용. 누르는 영역은 40px 를 지킨다.

export default function UnderlineTabs<T extends string>({
  items,
  value,
  onSelect,
  ariaLabel,
}: {
  items: { id: T; label: string }[];
  value: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="flex gap-4 whitespace-nowrap">
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(it.id)}
            className={`fc-index-tab min-h-10 text-body ${on ? 'on text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

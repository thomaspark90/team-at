'use client';

import Link from 'next/link';

// 알약 탭(2026-12-12 디자인 시스템 v2 D4) — 글자만 늘어놓고 고른 것에 가는 테두리 알약(.ta-seg).
// 같은 목록을 다르게 보기 · 값 하나 고르기(브랜드 · 기간 · 조 · 보기 방식)에 쓴다. 내용을 넘기는 탭은 밑줄(UnderlineNav), 거의 안 바꾸는 값은 드롭다운.
// 링크형(href)과 버튼형(onSelect) 둘 다 지원.

export type Segment = { id: string; label: string; href?: string };

export default function SegmentControl({
  items,
  value,
  onSelect,
  ariaLabel,
}: {
  items: Segment[];
  value: string;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="ta-seg">
      {items.map((it) => {
        const on = it.id === value;
        const cls = `ta-seg-item ${on ? 'ta-seg-on' : ''}`;
        return it.href ? (
          <Link key={it.id} href={it.href} role="tab" aria-selected={on} className={cls}>
            {it.label}
          </Link>
        ) : (
          <button key={it.id} type="button" role="tab" aria-selected={on} className={cls} onClick={() => onSelect?.(it.id)}>
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

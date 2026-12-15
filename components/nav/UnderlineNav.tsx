'use client';

import Link from 'next/link';

// 공용 밑줄 탭(2026-12-12 디자인 시스템 v2 D4) — 내용을 넘기는 탭(파트 · 국가 · 지점별 화면 · 화면 안 하위 섹션).
// 글자만 늘어놓고 고른 것에 1px 밑줄(.ta-utabs/.ta-utab/.ta-utab-on). 체크리스트 UnderlineTabs 와 같은 모양의 앱 공용판.
// 같은 목록을 다르게 보기(기간 · 조 · 보기 방식)는 알약(SegmentControl), 거의 안 바꾸는 값은 드롭다운.
// SegmentControl 과 같은 모양의 props — 링크형(href)과 버튼형(onSelect) 둘 다 지원.

export type UnderlineItem = { id: string; label: string; href?: string };

export default function UnderlineNav({
  items,
  value,
  onSelect,
  ariaLabel,
  className = '',
}: {
  items: UnderlineItem[];
  value: string;
  onSelect?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`ta-utabs ${className}`}>
      {items.map((it) => {
        const on = it.id === value;
        const cls = `ta-utab ${on ? 'ta-utab-on' : ''}`;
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

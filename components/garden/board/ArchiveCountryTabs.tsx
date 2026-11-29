'use client';

import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ETC } from '@/lib/garden/bean-groups';

// 필터 커피 아카이브(인덱스)의 국가 탭 — 전체 | 국가… | 그 외 (2026-11-29 대표 지시).
// 고정 목록(에티오피아 · 콜롬비아 · 과테말라)이 아니라 다뤄 본 원두 수로 정한다:
//   · 원두를 2종 이상 다룬 국가는 모두 따로 탭으로, 나머지(1종뿐인 국가 · 국가를 못 읽은 원두)는 「그 외」로.
//   · 탭이 한 줄에 다 안 들어가면 기준을 3종 이상 → 4종 이상 … 으로 스스로 올려 한 줄에 맞춘다. 화면이 넓어지면 다시 2종부터.
// 국가 순서는 다룬 원두가 많은 순(같으면 가나다순).

export const TAB_ALL = '전체';
export const TAB_ETC = '그 외';
const MIN_COUNT = 2;

export interface CountryTab {
  id: string; // '전체' · 국가명 · '그 외'
  n: number;
}

type RowRef = (el: HTMLDivElement | null) => void;

// countries — 실린 원두마다 그 국가(countryOf). 탭 줄 폭에 맞춰 기준을 올리는 일까지 여기서 한다.
// rowRef 는 탭 줄(ArchiveCountryTabs)에 그대로 넘긴다 — 탭 줄은 아카이브 화면에서만 생겨서 콜백 ref 로 받는다
export function useCountryTabs(countries: string[]): { tabs: CountryTab[]; listed: Set<string>; rowRef: RowRef } {
  const [el, rowRef] = useState<HTMLDivElement | null>(null);
  const [minCount, setMinCount] = useState(MIN_COUNT);
  const [measure, setMeasure] = useState(0); // 폭이 바뀔 때마다 올려 넘침을 다시 재게 한다(기준이 이미 2종이면 되돌리기만으로는 다시 그려지지 않는다)

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of countries) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [countries]);

  const { tabs, listed } = useMemo(() => {
    const named = Array.from(counts.entries())
      .filter(([c, n]) => c !== ETC && n >= minCount)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
    const listed = new Set(named.map(([c]) => c));
    const rest = countries.length - named.reduce((s, [, n]) => s + n, 0);
    const tabs: CountryTab[] = [{ id: TAB_ALL, n: countries.length }, ...named.map(([id, n]) => ({ id, n }))];
    if (rest > 0) tabs.push({ id: TAB_ETC, n: rest });
    return { tabs, listed };
  }, [counts, countries.length, minCount]);

  // 원두 구성이 바뀌면 2종 기준부터 다시 잰다
  useEffect(() => setMinCount(MIN_COUNT), [counts]);

  // 줄 폭이 바뀌면 2종 기준부터 다시 잰다(넓어졌으면 더 많은 국가가 들어간다)
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    let last = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === last) return;
      last = el.clientWidth;
      setMinCount(MIN_COUNT);
      setMeasure((n) => n + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);

  // 한 줄에 넘치면 기준을 한 단계 올린다 — 따로 뺄 국가가 남아 있는 동안만. 그리기 전에 끝나 깜빡이지 않는다
  useLayoutEffect(() => {
    if (!el || listed.size === 0) return;
    if (el.scrollWidth > el.clientWidth + 1) setMinCount((n) => n + 1);
  }, [el, tabs, listed, measure]);

  return { tabs, listed, rowRef };
}

export default function ArchiveCountryTabs({
  tabs,
  value,
  onChange,
  rowRef,
}: {
  tabs: CountryTab[];
  value: string;
  onChange: (id: string) => void;
  rowRef: RowRef;
}) {
  return (
    <div ref={rowRef} className="fc-index-tabs">
      {tabs.map((t) => {
        const on = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={on}
            className={`fc-index-tab text-body ${on ? 'on text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {t.id} <span className="tabular text-caption text-muted-foreground">{t.n}</span>
          </button>
        );
      })}
    </div>
  );
}

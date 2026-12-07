// 세일즈 그래프 시점 이름(2026-12-07 대표 지시) — 순수 함수, 테스트: tests/period-labels.test.ts.
//  - 월별: Jan, Feb, … — 해가 바뀐 첫 칸만 'Jan 27'처럼 두 자리 연도.
//  - 주별: W1(Jan), W2(Jan), … — 주는 월요일 시작(기존 주 집계), 소속 달과 몇째 주는 그 주 월요일 날짜 기준
//    (월요일이 1~7일이면 W1, 8~14일이면 W2 …).
//  - 일별: 12.1 처럼 월.일.
import { addDays } from '@/lib/garden/sales-report';
import type { Granularity } from '@/lib/garden/menu-sales';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const md = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;

/** 버킷 키(일 'YYYY-MM-DD' · 주 = 월요일 'YYYY-MM-DD' · 월 'YYYY-MM') 목록 → 축 이름. */
export function periodLabels(buckets: string[], gran: Granularity): string[] {
  return buckets.map((b, i) => {
    if (gran === 'day') return md(b);
    const mon = MONTHS[Number(b.slice(5, 7)) - 1];
    if (gran === 'week') return `W${Math.ceil(Number(b.slice(8, 10)) / 7)}(${mon})`;
    const newYear = i > 0 && b.slice(0, 4) !== buckets[i - 1].slice(0, 4);
    return newYear ? `${mon} ${b.slice(2, 4)}` : mon;
  });
}

/** 툴팁 제목 — 실제 날짜 범위를 함께(예: 'W1(Dec) · 12.1~12.7', 'Dec 2026'). */
export function periodTitles(buckets: string[], gran: Granularity): string[] {
  const labels = periodLabels(buckets, gran);
  return buckets.map((b, i) => {
    if (gran === 'day') return labels[i];
    if (gran === 'week') return `${labels[i]} · ${md(b)}~${md(addDays(b, 6))}`;
    return `${MONTHS[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`;
  });
}

/** 그래프 아래 기준 한 줄. */
export const periodNote = (gran: Granularity): string =>
  gran === 'week'
    ? '주는 월요일 시작 · W1(Jan) = 그 주 월요일이 1월의 몇째 주인지(월요일 1~7일이면 W1)'
    : gran === 'month'
      ? '해가 바뀐 달에만 연도 표기(Jan 27)'
      : '';

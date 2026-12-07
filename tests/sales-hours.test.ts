import { describe, expect, it } from 'vitest';
import { buildDayHourLines, buildGramTrend, isWeekend, type HourRow } from '@/lib/garden/sales-hours';
import { buildTrend, classifyRows } from '@/lib/garden/sales-report';

const row = (sale_date: string, hour: number, supply: number, extra: Partial<HourRow> = {}): HourRow => ({
  sale_date,
  hour,
  category: 'COFFEE',
  product: '아메리카노',
  qty: 1,
  supply,
  list_price: supply,
  store: 'yangjae',
  ...extra,
});

describe('isWeekend', () => {
  it('토·일만 주말', () => {
    expect(isWeekend('2026-12-05')).toBe(true); // 토
    expect(isWeekend('2026-12-06')).toBe(true); // 일
    expect(isWeekend('2026-12-07')).toBe(false); // 월
  });
});

describe('buildDayHourLines', () => {
  const range = { from: '2026-11-30', to: '2026-12-06' };
  it('판매 있는 날 수로 나눈 하루 평균, 양 끝의 작은 시각은 자른다', () => {
    const rows = [
      row('2026-12-01', 10, 40_000),
      row('2026-12-02', 10, 20_000),
      row('2026-12-02', 22, 5_000), // 하루 평균 1만 원 미만 → 잘림
      row('2026-12-05', 11, 90_000),
      row('2026-12-06', 11, 30_000),
      row('2026-12-08', 11, 999_999), // 기간 밖
    ];
    const d = buildDayHourLines(rows, range)!;
    expect(d.hours).toEqual([10, 11]);
    expect(d.weekdayDays).toBe(2);
    expect(d.weekendDays).toBe(2);
    expect(d.weekday).toEqual([30_000, 0]);
    expect(d.weekend).toEqual([0, 60_000]);
  });
  it('대분류로 거른다 · 진동벨 제외 · 없으면 null', () => {
    const rows = [row('2026-12-01', 10, 40_000), row('2026-12-01', 10, 0, { category: '#', product: '12' })];
    expect(buildDayHourLines(rows, range, '브런치')).toBeNull();
    expect(buildDayHourLines(rows, range, '음료')!.weekday).toEqual([40_000]);
  });
});

describe('buildGramTrend', () => {
  it('정가 ÷ 30원 = g, 칸마다 접시당 평균', () => {
    const b = (d: string, price: number) => row(d, 11, price * 0.8, { category: '브런치', product: '브런치바', list_price: price });
    const rows = [b('2026-11-24', 15_000), b('2026-11-25', 18_000), b('2026-12-01', 16_500)];
    const g = buildGramTrend(rows, ['2026-11-23', '2026-11-30'], { from: '2026-11-23', to: '2026-12-07' }, 'week')!;
    expect(g.map((p) => [p.plates, Math.round(p.grams ?? 0)])).toEqual([
      [2, 550],
      [1, 550],
    ]);
  });
  it('판매 개시 전(단가 규칙 없음)이면 null', () => {
    const rows = [row('2026-07-01', 11, 9_000, { category: '브런치', product: '브런치바' })];
    expect(buildGramTrend(rows, ['2026-06-29'], { from: '2026-06-29', to: '2026-07-05' }, 'week')).toBeNull();
  });
});

describe('buildTrend products 옵션', () => {
  it('전체에서도 상품 줄을 넣는다', () => {
    const rows = classifyRows([{ sale_date: '2026-12-01', ym: '2026-12', category: 'COFFEE', product: '아메리카노', option: '', qty: 2, supply: 8000 }]);
    const r = { from: '2026-11-30', to: '2026-12-06' };
    expect(buildTrend(rows, r, 'week').rows.map((x) => x.label)).toEqual(['커피']);
    expect(buildTrend(rows, r, 'week', undefined, { products: true }).rows.map((x) => x.label)).toEqual(['커피', '아메리카노']);
  });
});

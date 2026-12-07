import { describe, expect, it } from 'vitest';
import { buildGramTrend, buildHourItems, isWeekend, type HourRow } from '@/lib/garden/sales-hours';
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

describe('buildHourItems', () => {
  const range = { from: '2026-11-30', to: '2026-12-06' };
  const rows = [
    row('2026-12-01', 10, 40_000),
    row('2026-12-02', 10, 20_000, { product: '카페라떼', qty: 5 }),
    row('2026-12-02', 22, 5_000), // 하루 평균 1만 원 미만 → 잘림
    row('2026-12-05', 11, 90_000, { category: '브런치', product: '브런치바' }),
    row('2026-12-06', 11, 30_000),
    row('2026-12-08', 11, 999_999), // 기간 밖
  ];
  it('전체 · 대분류 · 상품군 · 상품, 분모는 가게 영업일 수', () => {
    const d = buildHourItems(rows, range)!;
    expect(d.hours).toEqual([10, 11]);
    expect([d.weekdayDays, d.weekendDays]).toEqual([2, 2]);
    expect(d.items.map((x) => x.key)).toEqual(['all', 'div:음료', 'div:브런치', '음료|커피', '음료|커피|카페라떼', '음료|커피|아메리카노', '브런치|브런치바', '브런치|브런치바|브런치바']);
    const all = d.items[0];
    expect(all.weekday.supply).toEqual([30_000, 0]);
    expect(all.weekend.supply).toEqual([0, 60_000]);
    const latte = d.items.find((x) => x.label === '카페라떼')!;
    expect(latte.weekday.qty).toEqual([2.5, 0]); // 5잔 ÷ 평일 2일
    expect(d.initial).toEqual(['all']);
  });
  it('대분류를 고르면 그 대분류 전체가 맨 앞 · 영업일은 가게 기준 · 없으면 null', () => {
    const d = buildHourItems(rows, range, '브런치')!;
    expect(d.items[0]).toMatchObject({ key: 'div:브런치', label: '브런치 전체' });
    expect(d.weekendDays).toBe(2);
    expect(d.items[0].weekend.supply).toEqual([45_000]);
    expect(buildHourItems(rows, range, '베이커리')).toBeNull();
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

import { describe, expect, it } from 'vitest';
import {
  baseProduct,
  buildPeriodReport,
  buildDaily,
  stableGroupKeys,
  buildTrend,
  bucketsInRange,
  classify,
  classifyRows,
  parseRange,
  previousRange,
  quickRanges,
  addMonths,
  shiftRangeByMonths,
  trendQuickRanges,
} from '@/lib/garden/sales-report';
import type { ItemRow } from '@/lib/garden/menu-sales';

const row = (sale_date: string, category: string, product: string, qty: number, supply: number): ItemRow => ({
  sale_date,
  ym: sale_date.slice(0, 7),
  category,
  product,
  option: '',
  qty,
  supply,
});

describe('classify', () => {
  it('maps POS categories to division and group', () => {
    expect(classify('COFFEE', '아메리카노')).toEqual({ division: '음료', group: '커피' });
    expect(classify('TEA', '말차 라떼')).toEqual({ division: '음료', group: '차' });
    expect(classify('FRUIT / BEVERAGE', '가든주스')).toEqual({ division: '음료', group: '과일음료' });
    expect(classify('FRUIT/BEVERAGE', '가든주스')).toEqual({ division: '음료', group: '과일음료' }); // 판교 표기
    expect(classify('브런치', '브런치바')).toEqual({ division: '브런치', group: '브런치바' });
    expect(classify('기타', '케이터링')).toEqual({ division: '기타', group: '기타' });
  });
  it('excludes buzzer number rows', () => {
    expect(classify('#', '7')).toBeNull();
    expect(classify('진동벨', '3')).toBeNull();
  });
  it('groups bakery by name keyword, first match wins', () => {
    expect(classify('BAKERY', '버터크림스콘')?.group).toBe('스콘');
    expect(classify('BAKERY', '얼그레이 휘낭시에')?.group).toBe('휘낭시에');
    expect(classify('BAKERY', '트러플 잠봉 바게트')?.group).toBe('샌드위치');
    expect(classify('BAKERY', '시즈널 조각 케이크')?.group).toBe('케이크·디저트');
    expect(classify('BAKERY', '우유식빵')?.group).toBe('식사빵');
    expect(classify('BAKERY', '크랜베리버터')?.group).toBe('버터·곁들임');
    expect(classify('BAKERY', '케이터링')?.group).toBe('기타 베이커리');
  });
});

describe('baseProduct', () => {
  it('strips take out suffix in any spacing', () => {
    expect(baseProduct('아메리카노 (take out)')).toEqual({ name: '아메리카노', takeout: true });
    expect(baseProduct('착즙 오렌지주스(take out)')).toEqual({ name: '착즙 오렌지주스', takeout: true });
    expect(baseProduct('아메리카노')).toEqual({ name: '아메리카노', takeout: false });
  });
});

describe('ranges', () => {
  it('quick ranges anchor on last data day and clamp to first', () => {
    const q = Object.fromEntries(quickRanges('2026-05-07', '2026-12-04').map((r) => [r.key, r.range]));
    expect(q['7d']).toEqual({ from: '2026-11-28', to: '2026-12-04' });
    expect(q.month).toEqual({ from: '2026-12-01', to: '2026-12-04' });
    expect(q.prev).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(q.all).toEqual({ from: '2026-05-07', to: '2026-12-04' });
    expect(quickRanges('2026-12-01', '2026-12-04').find((r) => r.key === '30d')!.range.from).toBe('2026-12-01');
  });
  it('addMonths clamps to month end', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-04', -3)).toBe('2026-09-04');
    expect(addMonths('2026-02-10', -3)).toBe('2025-11-10');
  });
  it('trend quick ranges step by 3 months and drop spans longer than the data', () => {
    const t = trendQuickRanges('2026-05-07', '2026-12-04');
    expect(t.map((r) => r.key)).toEqual(['3m', '6m', 'all']);
    expect(t[0].range).toEqual({ from: '2026-09-05', to: '2026-12-04' });
    expect(t[1].range).toEqual({ from: '2026-06-05', to: '2026-12-04' });
    expect(t[2].range).toEqual({ from: '2026-05-07', to: '2026-12-04' });
  });
  it('shiftRangeByMonths moves the window and stops at data edges', () => {
    const r = { from: '2026-09-05', to: '2026-12-04' };
    expect(shiftRangeByMonths(r, -3, '2026-05-07', '2026-12-04')).toEqual({ from: '2026-06-05', to: '2026-09-04' });
    expect(shiftRangeByMonths(r, 3, '2026-05-07', '2026-12-04')).toBeNull();
    expect(shiftRangeByMonths({ from: '2026-06-05', to: '2026-09-04' }, -3, '2026-05-07', '2026-12-04')).toEqual({ from: '2026-05-07', to: '2026-06-04' });
    expect(shiftRangeByMonths({ from: '2026-05-07', to: '2026-06-04' }, -3, '2026-05-07', '2026-12-04')).toBeNull();
  });
  it('previous range has the same length', () => {
    expect(previousRange({ from: '2026-11-01', to: '2026-11-30' })).toEqual({ from: '2026-10-02', to: '2026-10-31' });
  });
  it('parseRange falls back and swaps', () => {
    const fb = { from: '2026-01-01', to: '2026-01-31' };
    expect(parseRange(undefined, 'x', fb)).toEqual(fb);
    expect(parseRange('2026-03-10', '2026-03-01', fb)).toEqual({ from: '2026-03-01', to: '2026-03-10' });
  });
  it('bucketsInRange fills weeks from Monday', () => {
    expect(bucketsInRange({ from: '2026-11-25', to: '2026-12-08' }, 'week')).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(bucketsInRange({ from: '2026-10-15', to: '2026-12-04' }, 'month')).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});

const rows = classifyRows([
  row('2026-11-02', 'COFFEE', '아메리카노', 10, 40000),
  row('2026-11-02', 'COFFEE', '아메리카노 (take out)', 5, 20000),
  row('2026-11-03', 'TEA', '말차 라떼', 2, 11000),
  row('2026-11-03', '브런치', '브런치바', 4, 50000),
  row('2026-11-03', 'BAKERY', '휘낭시에', 3, 9000),
  row('2026-11-03', '#', '7', 9, 0),
  row('2026-12-01', 'COFFEE', '아메리카노', 1, 4000), // 기간 밖
]);
const nov = { from: '2026-11-01', to: '2026-11-30' };

describe('buildPeriodReport', () => {
  it('sums the period, merges take out, drops buzzers', () => {
    const r = buildPeriodReport(rows, nov);
    expect(r.total).toEqual({ qty: 24, supply: 130000, takeoutQty: 5 });
    expect(r.days).toBe(2);
    expect(r.divisions.map((d) => d.division)).toEqual(['음료', '브런치', '베이커리']);
    const ame = r.products.find((p) => p.name === '아메리카노')!;
    expect(ame).toMatchObject({ qty: 15, supply: 60000, takeoutQty: 5, group: '커피' });
  });
  it('filters by division and orders groups by revenue', () => {
    const r = buildPeriodReport(rows, nov, '음료');
    expect(r.total.qty).toBe(17);
    expect(r.groups.map((g) => [g.group, g.supply, g.products])).toEqual([
      ['커피', 60000, 1],
      ['차', 11000, 1],
    ]);
  });
});

describe('buildTrend', () => {
  it('division view lists group subtotal then its products', () => {
    const t = buildTrend(rows, { from: '2026-11-01', to: '2026-12-04' }, 'month', '음료');
    expect(t.buckets).toEqual(['2026-11', '2026-12']);
    expect(t.rows.map((r) => [r.label, r.isGroup, r.qty])).toEqual([
      ['커피', true, [15, 1]],
      ['아메리카노', false, [15, 1]],
      ['차', true, [2, 0]],
      ['말차 라떼', false, [2, 0]],
    ]);
  });
  it('overall view has group rows only, in division order', () => {
    const t = buildTrend(rows, nov, 'month');
    expect(t.rows.map((r) => [r.sub, r.label])).toEqual([
      ['음료', '커피'],
      ['음료', '차'],
      ['브런치', '브런치바'],
      ['베이커리', '휘낭시에'],
    ]);
  });
});

describe('chart helpers', () => {
  it('stableGroupKeys keeps a fixed order regardless of revenue', () => {
    expect(stableGroupKeys(['음료|차', '베이커리|스콘', '음료|커피', '브런치|브런치바'])).toEqual(['음료|커피', '음료|차', '브런치|브런치바', '베이커리|스콘']);
  });
  it('buildDaily fills closed days with zero', () => {
    const d = buildDaily(rows, { from: '2026-11-01', to: '2026-11-03' });
    expect(d.map((p) => [p.date, p.qty])).toEqual([
      ['2026-11-01', 0],
      ['2026-11-02', 15],
      ['2026-11-03', 9],
    ]);
  });
});

import { partialBuckets } from '@/lib/garden/sales-report';
describe('partialBuckets — 일부 기간 칸', () => {
  it('주: 첫 주가 월요일 전에 시작하거나 끝 주가 일요일 전에 끝나면 일부', () => {
    // 2026-11-02(월) · 11-09 · 11-30(월). 기간 11-05~12-04
    expect(partialBuckets(['2026-11-02', '2026-11-09', '2026-11-30'], { from: '2026-11-05', to: '2026-12-04' }, 'week')).toEqual([true, false, true]);
    expect(partialBuckets(['2026-11-02'], { from: '2026-11-02', to: '2026-11-08' }, 'week')).toEqual([false]);
  });
  it('월: 말일 계산(2월·12월 포함)', () => {
    expect(partialBuckets(['2026-02', '2026-12'], { from: '2026-02-01', to: '2026-12-31' }, 'month')).toEqual([false, false]);
    expect(partialBuckets(['2026-02', '2026-12'], { from: '2026-02-02', to: '2026-12-30' }, 'month')).toEqual([true, true]);
  });
});

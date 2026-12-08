import { describe, expect, it } from 'vitest';
import { computeBeanDaily } from '@/lib/garden/bean-usage-daily';
import type { ItemRow } from '@/lib/garden/menu-sales';

const row = (sale_date: string, option: string, qty: number, product = '아메리카노'): ItemRow =>
  ({ sale_date, ym: sale_date.slice(0, 7), category: 'COFFEE', product, option, qty, supply: 0, gross: 0, store: 'yangjae' }) as unknown as ItemRow;

describe('computeBeanDaily', () => {
  // 2026-12-01(화)~12-07(월). 12-03·06 휴무(행 없음). 12-05(토) 휴일.
  const rows = [
    row('2026-12-01', '스테이', 10),
    row('2026-12-02', '스테이 / 샷추가', 5), // 10샷
    row('2026-12-04', '디카페인', 4),
    row('2026-12-05', '스테이', 20),
    row('2026-12-07', '스테이', 30),
    row('2026-12-07', '스테이', 3, '브루잉 에티오피아'), // 브루잉 제외
  ];
  const weather = new Map([
    ['2026-12-01', { tmax: 5, rainMm: 0 }],
    ['2026-12-02', { tmax: -2, rainMm: 3 }],
    ['2026-12-04', { tmax: 4, rainMm: 0 }],
  ]);
  const [r] = computeBeanDaily(rows, weather, 7);

  it('POS 마지막 날부터 거꾸로 창을 잡고 날짜를 빠짐없이 채운다', () => {
    expect(r.from).toBe('2026-12-01');
    expect(r.to).toBe('2026-12-07');
    expect(r.days).toHaveLength(7);
  });

  it('휴무(행 없음)·휴일을 구분하고 kg 은 샷×20g×1.1', () => {
    const d3 = r.days.find((d) => d.date === '2026-12-03')!;
    expect(d3.open).toBe(false);
    expect(r.days.find((d) => d.date === '2026-12-06')!.holiday).toBe(true);
    expect(r.days.find((d) => d.date === '2026-12-01')!.kg['스테이(메인)']).toBeCloseTo(0.22);
    expect(r.days.find((d) => d.date === '2026-12-07')!.totalKg).toBeCloseTo(0.66);
  });

  it('비·기온은 평일만, 휴무일은 평균에서 뺀다', () => {
    const get = (label: string) => r.bands.find((b) => b.label === label);
    expect(get('평일')!.days).toBe(4); // 12-01, 02, 04, 07
    expect(get('휴일(토·일·공휴일)')!.days).toBe(1); // 12-05 (06 은 휴무)
    expect(get('비 1mm 이상')!.days).toBe(1);
    expect(get('영하')!.days).toBe(1);
    expect(get('10–18°')).toBeUndefined();
  });
});

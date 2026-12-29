import { describe, expect, it } from 'vitest';
import type { PurchaseRecord } from '@/lib/types';
import { changerName, changeTime, mergePriceLogs, offsetChangeText, priceChangeText, withPriceChange } from '@/lib/garden/price-log';
import { latestByLot } from '@/lib/garden/lots';

const actor = { email: 'a@example.com', name: '담당자' };

describe('판매가 변경 기록', () => {
  it('바뀐 값만 최신순으로 쌓고, 같은 값 재저장은 남기지 않는다', () => {
    const one = withPriceChange(undefined, null, 7000, actor, '2026-12-17T01:00:00.000Z');
    const two = withPriceChange(one, 7000, 7500, actor, '2026-12-17T02:00:00.000Z');
    expect(two).toHaveLength(2);
    expect(two![0]).toEqual({ at: '2026-12-17T02:00:00.000Z', by: 'a@example.com', byName: '담당자', from: 7000, to: 7500 });
    expect(withPriceChange(two, 7500, 7500, actor, '2026-12-17T03:00:00.000Z')).toBe(two);
    expect(one).toHaveLength(1); // 원본은 그대로
  });

  it('문구 — 첫 책정 · 변경 · 해제 · 판교 차액', () => {
    expect(priceChangeText({ from: null, to: 7000 })).toBe('7,000원 책정');
    expect(priceChangeText({ from: 7000, to: 7500 })).toBe('7,000원 → 7,500원');
    expect(priceChangeText({ from: 7500, to: null })).toBe('7,500원 → 책정 해제');
    expect(offsetChangeText({ price: 8000, from: -500, to: -1000 })).toBe('양재천 8,000원 행 · 판교 7,500원 → 7,000원');
  });

  it('대표 계정은 연재님으로 — 이미 대표로 저장된 기록도', () => {
    expect(changerName('대표')).toBe('연재님');
    expect(changerName('담당자')).toBe('담당자');
    expect(changerName('')).toBe('이름 없음');
  });

  it('시각은 한국 시간 — UTC 로는 전날이어도 한국 날짜로', () => {
    expect(changeTime('2026-12-16T15:05:00.000Z')).toBe('26.12.17 00:05');
  });

  it('재저장으로 대체되는 기록들의 변경 기록을 합친다', () => {
    const a = withPriceChange(undefined, null, 7000, actor, '2026-12-17T01:00:00.000Z');
    const b = withPriceChange(undefined, null, 8000, actor, '2026-12-17T02:00:00.000Z');
    expect(mergePriceLogs([{ priceLog: a }, {}, { priceLog: b }])!.map((c) => c.to)).toEqual([8000, 7000]);
    expect(mergePriceLogs([{}])).toBeUndefined();
  });
});

describe('판매가 블록이 보는 기록', () => {
  it('재발주분은 자기 줄의 기록, 첫 발주 줄은 첫 발주 기록', () => {
    const rec = (id: string, createdAt: string, lot?: string) => ({ id, createdAt, lot, bean: '테스트 게이샤' }) as unknown as PurchaseRecord;
    const m = latestByLot([rec('old', '2026-11-01T00:00:00Z'), rec('new', '2026-12-01T00:00:00Z', '2026-12-01')]);
    expect(m.get('테스트 게이샤')?.id).toBe('old');
    expect(m.get('테스트 게이샤@2026-12-01')?.id).toBe('new');
  });
});

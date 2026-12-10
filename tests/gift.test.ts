import { describe, expect, it } from 'vitest';
import { cleanBoardMemo, internalCost, needsPrice } from '@/lib/garden/gift';
import { receiveTodo } from '@/lib/garden/receive';

describe('선물 원두 · 라인업 코멘트', () => {
  it('코멘트 정리 — 공백 정리 · 빈 값은 없음 · 40자 제한', () => {
    expect(cleanBoardMemo('  선물   원두 ')).toBe('선물 원두');
    expect(cleanBoardMemo('   ')).toBeUndefined();
    expect(cleanBoardMemo(3)).toBeUndefined();
    expect(cleanBoardMemo('가'.repeat(50))).toHaveLength(40);
  });

  it('선물 원두는 판매가 책정 대기에서 빠진다', () => {
    expect(needsPrice({ chosenPrice: null })).toBe(true);
    expect(needsPrice({ chosenPrice: null, gift: true })).toBe(false);
    expect(needsPrice({ chosenPrice: 6000 })).toBe(false);
  });

  it('선물 원두는 원두카드 요청 단계가 없다', () => {
    const at = { by: 'a', at: '2026-12-10T00:00:00Z' };
    expect(receiveTodo({ roastDate: '2026-12-10', beanEnConfirmed: at }).cardRequest).toBe(true);
    const gift = receiveTodo({ roastDate: '2026-12-10', beanEnConfirmed: at, gift: true });
    expect(gift.cardRequest).toBe(false);
    expect(gift.done).toBe(true);
  });
});

describe('내부 소진용', () => {
  it('선물이나 내부 소진용이면 판매가 책정 대기에서 빠진다', () => {
    expect(needsPrice({ chosenPrice: null, internal: true })).toBe(false);
  });
  it('매입가 비율 — VAT 별도 매입가는 ×1.1 환산 후 원두 판매가로 나눈다', () => {
    const settings = { capacityG: 200, yieldRate: 1, doseG: 20, vatIncluded: false } as never;
    const c = internalCost({ purchasePrice: 20000, settings }, 44000, 20);
    expect(c.buyGross).toBeCloseTo(22000); // 20,000 × 1.1
    expect(c.ratio).toBeCloseTo(0.5); // 22,000 ÷ 44,000
    expect(c.cupBuy).toBeCloseTo(2200); // 22,000 ÷ 200g × 20g
    expect(c.cupBag).toBeCloseTo(4400); // 44,000 ÷ 200g × 20g
  });
});

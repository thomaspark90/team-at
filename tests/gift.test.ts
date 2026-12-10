import { describe, expect, it } from 'vitest';
import { cleanBoardMemo, needsPrice } from '@/lib/garden/gift';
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

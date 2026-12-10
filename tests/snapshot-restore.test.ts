import { describe, expect, it } from 'vitest';
import type { DripRecipe, PurchaseRecord } from '@/lib/types';
import { restorePlan, snapshotBeans } from '@/lib/garden/snapshot-restore';

const rec = (beanKey: string, brewType: 'ice' | 'hot', id: string) =>
  ({ id, beanKey, brewType, bean: beanKey, doseG: 18, waterG: 230, tempC: 91, grind: '', totalTime: '3:00', notes: '', updatedAt: '2026-12-01' }) as DripRecipe & { id: string };

describe('필터커피 타임머신', () => {
  const snap = {
    recipes: [rec('a', 'hot', 'r1'), rec('a', 'ice', 'r2'), rec('b', 'hot', 'r3')],
    purchases: [{ id: 'p1', bean: 'a' } as PurchaseRecord],
    feedback: [],
  };

  it('지금 비어 있는 자리만 되살린다 — 있는 레시피는 덮어쓰지 않는다', () => {
    const now = { recipes: [rec('a', 'hot', 'new')], purchaseIds: new Set<string>(), feedbackIds: new Set<string>() };
    const plan = restorePlan(snap, 'a', now);
    expect(plan.recipes.map((r) => r.id)).toEqual(['r2']);
    expect(plan.purchases.map((p) => p.id)).toEqual(['p1']);
  });

  it('원두별 요약 — 되살릴 게 있는 원두가 위로', () => {
    const now = { recipes: [rec('a', 'hot', 'r1'), rec('a', 'ice', 'r2')], purchaseIds: new Set(['p1']), feedbackIds: new Set<string>() };
    const rows = snapshotBeans(snap, now);
    expect(rows[0]).toMatchObject({ beanKey: 'b', missingRecipes: 1 });
    expect(rows[1]).toMatchObject({ beanKey: 'a', missingRecipes: 0, missingPurchases: 0 });
  });
});

import type { BrewFeedback, DripRecipe, PurchaseRecord } from '@/lib/types';
import { beanKeyOf } from '@/lib/garden/lots';
import { brewTypeOfRecipe, storeOfRecipe } from '@/lib/garden/recipe-store';

// 필터커피 타임머신 — 스냅샷과 지금 데이터를 비교해 '되살릴 수 있는 것'을 고른다 (2026-12-10 대표 지시).
// 복구는 비어 있는 자리만 채운다 — 지금 있는 레시피·기록은 절대 덮어쓰지 않는다(사용자 편집 보존).
// 저장·목록은 lib/garden/snapshots.ts(서버), 여기는 계산만.

export type SnapshotKind = 'weekly' | 'manual' | 'before-delete';

export interface GardenSnapshot {
  takenAt: string; // ISO
  kind: SnapshotKind;
  note?: string; // before-delete — 어떤 원두를 지우기 직전인지
  recipes: (DripRecipe & { id: string })[];
  purchases: PurchaseRecord[];
  feedback: BrewFeedback[];
}

const slotOf = (r: DripRecipe) => `${r.beanKey}|${brewTypeOfRecipe(r)}|${storeOfRecipe(r)}`;

export interface SnapshotBeanRow {
  beanKey: string;
  bean: string;
  recipes: number; // 스냅샷에 있는 레시피 수
  missingRecipes: number; // 그중 지금 자리가 비어 있는 수 — 되살릴 수 있는 수
  missingPurchases: number;
  missingFeedback: number;
}

/** 스냅샷의 원두별 요약 — 되살릴 게 있는 원두가 위로, 그 안에서는 이름순 */
export function snapshotBeans(
  snap: Pick<GardenSnapshot, 'recipes' | 'purchases' | 'feedback'>,
  now: { recipes: DripRecipe[]; purchaseIds: Set<string>; feedbackIds: Set<string> }
): SnapshotBeanRow[] {
  const nowSlots = new Set(now.recipes.map(slotOf));
  const rows = new Map<string, SnapshotBeanRow>();
  const rowOf = (beanKey: string, bean: string) => {
    let r = rows.get(beanKey);
    if (!r) rows.set(beanKey, (r = { beanKey, bean, recipes: 0, missingRecipes: 0, missingPurchases: 0, missingFeedback: 0 }));
    return r;
  };
  for (const r of snap.recipes) {
    const row = rowOf(r.beanKey, r.bean);
    row.recipes++;
    if (!nowSlots.has(slotOf(r))) row.missingRecipes++;
  }
  for (const p of snap.purchases) {
    const row = rowOf(beanKeyOf(p), p.bean);
    if (!now.purchaseIds.has(p.id)) row.missingPurchases++;
  }
  for (const f of snap.feedback) {
    const row = rowOf(f.beanKey, f.bean);
    if (!now.feedbackIds.has(f.id)) row.missingFeedback++;
  }
  const missing = (r: SnapshotBeanRow) => r.missingRecipes + r.missingPurchases + r.missingFeedback;
  return Array.from(rows.values()).sort((a, b) => Number(missing(b) > 0) - Number(missing(a) > 0) || a.bean.localeCompare(b.bean, 'ko'));
}

/** 한 원두를 되살릴 때 쓸 기록 — 지금 비어 있는 자리·id 만 */
export function restorePlan(
  snap: Pick<GardenSnapshot, 'recipes' | 'purchases' | 'feedback'>,
  beanKey: string,
  now: { recipes: DripRecipe[]; purchaseIds: Set<string>; feedbackIds: Set<string> }
) {
  const nowSlots = new Set(now.recipes.map(slotOf));
  return {
    recipes: snap.recipes.filter((r) => r.beanKey === beanKey && !nowSlots.has(slotOf(r))),
    purchases: snap.purchases.filter((p) => beanKeyOf(p) === beanKey && !now.purchaseIds.has(p.id)),
    feedback: snap.feedback.filter((f) => f.beanKey === beanKey && !now.feedbackIds.has(f.id)),
  };
}

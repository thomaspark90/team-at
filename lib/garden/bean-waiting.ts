import { STORES, type BeanMeta, type DripRecipe, type StoreId } from '@/lib/types';
import { recipesForStore } from '@/lib/garden/recipe-store';

// 판매 대기 유지(2026-11-29 대표 지시) — 레시피가 없던 원두(보드의 '대기 중')에 레시피를 만들어도
// 판매 중으로 올라가지 않는다. [판매 시작]을 눌러야만 라인업에 올라간다.
// 서버(/api/garden-recipes 저장)와 보드 화면(저장 직후 반영)이 같은 판정을 쓴다.

/**
 * 이 저장으로 그 원두의 레시피가 '처음 보이게 되는' 지점 — 그 지점들을 판매 대기로 둔다.
 * 판교는 자기 레시피가 없으면 양재천 레시피를 대신 보여주므로, 양재천에서 처음 만들면 두 지점 모두 해당된다.
 * 이미 레시피가 보이던 지점(판매 중이든 대기든)은 건드리지 않는다.
 */
export function storesNewlyShowingBean(before: DripRecipe[], saved: DripRecipe): StoreId[] {
  const shows = (recipes: DripRecipe[], store: StoreId) =>
    recipesForStore(recipes, store).some((x) => x.recipe.beanKey === saved.beanKey);
  const after = [...before, saved];
  return STORES.map((s) => s.id).filter((id) => !shows(before, id) && shows(after, id));
}

/** 원두 메타 목록에 판매 대기 지점을 더한다 — 메타가 없던 원두는 새로 만든다. 더할 지점이 없으면 그대로 돌려준다. */
export function addWaitingStores(
  metas: BeanMeta[],
  beanKey: string,
  bean: string,
  stores: StoreId[],
  by?: string
): BeanMeta[] {
  if (stores.length === 0) return metas;
  const now = new Date().toISOString();
  const merge = (list: StoreId[] = []) => Array.from(new Set([...list, ...stores]));
  return metas.some((m) => m.beanKey === beanKey)
    ? metas.map((m) => (m.beanKey === beanKey ? { ...m, waitingStores: merge(m.waitingStores) } : m))
    : [...metas, { beanKey, bean, tasting: '', waitingStores: merge(), updatedAt: now, ...(by ? { updatedBy: by } : {}) }];
}

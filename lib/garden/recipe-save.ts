import type { BrewType, DripRecipe, StoreId } from '@/lib/types';
import { applyDraft, type QuickDraft } from '@/lib/garden/recipe-quick-edit';

// 조절값 저장 — '레시피 수정'(RecipeQuickEdit)과 푸어 시각 창(PourTimeDialog)이 같은 길로 저장한다. 실패하면 화면에 띄울 문구로 던진다.
export async function saveRecipeDraft(p: {
  store: StoreId;
  beanKey: string;
  bean: string;
  brewType: BrewType;
  recipe: DripRecipe;
  draft: QuickDraft;
  orig: QuickDraft;
  staff: string;
}): Promise<DripRecipe> {
  const res = await fetch('/api/garden-recipes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      beanKey: p.beanKey,
      brewType: p.brewType,
      store: p.store,
      bean: p.bean,
      ...applyDraft(p.recipe, p.draft, p.orig),
      grind: p.draft.mesh != null ? '' : p.recipe.grind,
      notes: p.recipe.notes,
      presetId: p.recipe.presetId ?? null,
      updatedByName: p.staff || undefined,
    }),
  }).catch(() => null);
  if (!res?.ok) {
    const j = await res?.json().catch(() => null);
    throw new Error(j?.error ?? '레시피 저장에 실패했어요. 다시 시도해 주세요.');
  }
  return (await res.json()) as DripRecipe;
}

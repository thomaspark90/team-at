import { STORES, type BeanMeta, type PurchaseRecord, type StoreId } from '@/lib/types';
import { normalize } from '@/lib/pricing';

// 원두명에서 국가 추출 — 필터커피·태블릿 보드의 국가별 정렬용 (구 GardenRecipes에서 이식)
const COUNTRIES = [
  '에티오피아', '케냐', '콜롬비아', '브라질', '과테말라', '온두라스', '파나마', '페루',
  '코스타리카', '엘살바도르', '니카라과', '볼리비아', '에콰도르', '르완다', '부룬디',
  '인도네시아', '예멘', '멕시코', '인도', '베트남', '탄자니아', '우간다', '파푸아뉴기니', '중국',
];
export const ETC = '기타';
export const countryOf = (bean: string) => {
  const b = normalize(bean);
  return COUNTRIES.find((c) => b.includes(normalize(c))) ?? ETC;
};

// 보관 여부 — 보관 이후 같은 원두 발주가 새로 들어왔으면 자동 해제로 본다
// 품절은 지점별(2026-11-29) — store 를 주면 그 지점 기준(공통 보관 archivedAt 또는 그 지점 품절),
// 안 주면 '모든 지점에서 내려갔는지'(공통 보관이거나 모든 지점이 품절)로 본다.
export const isBeanArchived = (
  meta: BeanMeta | undefined,
  latest: Pick<PurchaseRecord, 'createdAt'> | undefined,
  store?: StoreId
) => {
  const at = archivedAtOf(meta, store);
  if (!at) return false;
  return !(latest && latest.createdAt.localeCompare(at) > 0);
};

/** 보관(품절) 시각 — store 기준. 없으면 null */
export const archivedAtOf = (meta: BeanMeta | undefined, store?: StoreId): string | null => {
  if (meta?.archivedAt) return meta.archivedAt;
  const by = meta?.archivedByStore;
  if (!by) return null;
  if (store) return by[store] ?? null;
  const all = STORES.map((s) => by[s.id]);
  return all.every(Boolean) ? (all as string[]).sort().at(-1)! : null;
};

// 원두 노트 결정 — 레시피에서 직접 편집했으면(빈 값 포함) 그 값, 아니면 레시피 노트 → 발주 때 노트 순 (2026-10-31)
export const resolveTasting = (meta: BeanMeta | undefined, purchaseNote: string | undefined) => {
  if (meta?.tastingEdited) return meta.tasting ?? '';
  if (meta?.tasting?.trim()) return meta.tasting;
  return purchaseNote?.trim() ?? '';
};

/**
 * 품절 · 되돌리기 적용 — store 를 주면 그 지점만, 안 주면 두 지점 공통(장부 화면 · 옛 화면).
 * 공통 보관(archivedAt) 상태에서 한 지점만 되돌리면, 나머지 지점은 그 시각 그대로 품절로 남긴다.
 */
export function applyArchive(
  prev: Pick<BeanMeta, 'archivedAt' | 'archivedByStore'> | undefined,
  archived: boolean,
  store: StoreId | undefined,
  now: string
): { archivedAt: string | null; archivedByStore: Partial<Record<StoreId, string>> } {
  if (!store) return { archivedAt: archived ? now : null, archivedByStore: {} };
  const by: Partial<Record<StoreId, string>> = { ...(prev?.archivedByStore ?? {}) };
  if (archived) {
    by[store] = now;
    return { archivedAt: prev?.archivedAt ?? null, archivedByStore: by };
  }
  if (prev?.archivedAt) for (const s of STORES) by[s.id] = by[s.id] ?? prev.archivedAt;
  delete by[store];
  return { archivedAt: null, archivedByStore: by };
}

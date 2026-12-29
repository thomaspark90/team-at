// 메뉴 원가 — 타입. 결정 근거: 2026-12-22 그릴 세션(supabase/migrations/20261222100000_menu_cost.sql 머리말).
// 금액은 모두 원, VAT 포함 기준.

export type Unit = 'g' | 'ml' | 'ea';
export const UNIT_LABEL: Record<Unit, string> = { g: 'g', ml: 'ml', ea: '개' };

export type IngredientKind = 'buy' | 'make';

/** 레시피 한 줄 — 재료 × 사용량. */
export interface Line {
  ingredientId: number;
  qty: number;
  unit: Unit;
}

export interface Ingredient {
  id: number;
  kind: IngredientKind;
  name: string;
  price: number; // 사는 재료의 구매가(원). 만드는 재료는 0
  vatIncluded: boolean;
  packQty: number; // 사는 재료: 구매 용량 합계 / 만드는 재료: 완성량 (g · ml · 개)
  packUnit: Unit; // 기준 단위
  gPerMl: number | null; // 환산값 — 1ml 가 몇 g
  yieldRate: number; // 수율 0~1
  priceDate: string | null;
  lines: Line[]; // 만드는 재료의 레시피
  reorderItemId: number | null;
  note: string;
  updatedAt: string;
  updatedByName: string | null;
}

export interface PackSet {
  id: number;
  name: string;
  lines: Line[];
}

export type MenuCategory = 'drink' | 'dessert' | 'brunch';
export const CATEGORY_LABEL: Record<MenuCategory, string> = { drink: '음료', dessert: '디저트', brunch: '브런치' };

export type MenuStatus = 'draft' | 'confirmed' | 'archived';
export const STATUS_LABEL: Record<MenuStatus, string> = { draft: '검토 중', confirmed: '확정', archived: '보관' };

/** 계산된 레시피 한 줄 — 저장본에도 이 모양 그대로 들어간다. */
export interface CostedLine {
  ingredientId: number;
  name: string;
  qty: number;
  unit: Unit;
  baseUnit: Unit; // 그 재료의 기준 단위
  unitPrice: number; // 기준 단위 1 당 원(VAT 포함, 수율 반영)
  cost: number; // 이 줄의 금액(원)
}

/** 저장본에 담기는 내용. */
export interface SnapshotDetail {
  yieldCount: number;
  lines: CostedLine[]; // 레시피(한 번 만드는 양 기준)
  packSetName: string | null;
  packLines: CostedLine[]; // 포장 세트(한 개 기준)
}

export interface Snapshot {
  id: number;
  variantId: number;
  salePrice: number | null; // 매장(홀) 판매가
  takeoutDiscount: number; // 저장 당시 포장 할인(원). 포장 판매가 = 매장 판매가 − 이 값
  costStore: number;
  costTakeout: number;
  detail: SnapshotDetail;
  confirmed: boolean;
  savedAt: string;
  savedByName: string | null;
}

export interface Variant {
  id: number;
  menuId: number;
  name: string;
  salePrice: number | null; // 예정 판매가 — 매장(홀) 기준
  packSetId: number | null;
  lines: Line[];
  latest: Snapshot | null; // 가장 최근 저장본 — 화면의 대표 숫자
  snapshotCount: number;
}

export interface Menu {
  id: number;
  name: string;
  category: MenuCategory;
  status: MenuStatus;
  yieldCount: number;
  note: string;
  updatedAt: string;
  updatedByName: string | null;
  variants: Variant[];
}

export interface Settings {
  targetMin: number | null; // 목표 원가율 아래 끝(0.25 = 25%)
  targetMax: number | null;
  takeoutDiscount: number; // 포장 할인(원, VAT 포함) — 모든 메뉴 공통. 포장 판매가 = 매장 판매가 − 이 값
}

export interface Board {
  ingredients: Ingredient[];
  packSets: PackSet[];
  menus: Menu[];
  settings: Settings;
}

/** 재료 단가 변경 이력 한 줄 — 바뀌기 전 값. */
export interface PriceHistory {
  id: number;
  price: number;
  vatIncluded: boolean;
  packQty: number;
  packUnit: Unit;
  gPerMl: number | null;
  yieldRate: number;
  priceDate: string | null;
  replacedAt: string;
  replacedByName: string | null;
}

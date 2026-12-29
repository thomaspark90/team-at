import type { SupabaseClient } from '@supabase/supabase-js';
import { costVariant, indexIngredients, type VariantCost } from './calc';
import type { Board, Ingredient, Line, Menu, PackSet, PriceHistory, Settings, Snapshot, SnapshotDetail, Unit, Variant } from './types';

// 메뉴 원가 조회 · 저장본 만들기(서버). 계산은 calc.ts, 여기는 DB 행 ↔ 타입 변환과 묶기만 한다.

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v) || 0;
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const linesOf = (v: unknown): Line[] =>
  Array.isArray(v) ? (v as Row[]).map((l) => ({ ingredientId: num(l.ingredientId), qty: num(l.qty), unit: l.unit as Unit })) : [];

export const toIngredient = (r: Row): Ingredient => ({
  id: num(r.id),
  kind: r.kind === 'make' ? 'make' : 'buy',
  name: String(r.name ?? ''),
  price: num(r.price),
  vatIncluded: r.vat_included !== false,
  packQty: num(r.pack_qty),
  packUnit: r.pack_unit as Unit,
  gPerMl: numOrNull(r.g_per_ml),
  yieldRate: num(r.yield_rate) || 1,
  priceDate: (r.price_date as string | null) ?? null,
  lines: linesOf(r.lines),
  reorderItemId: numOrNull(r.reorder_item_id),
  note: String(r.note ?? ''),
  updatedAt: String(r.updated_at ?? ''),
  updatedByName: (r.updated_by_name as string | null) ?? null,
});

const toPackSet = (r: Row): PackSet => ({ id: num(r.id), name: String(r.name ?? ''), lines: linesOf(r.lines) });

export const toSnapshot = (r: Row): Snapshot => ({
  id: num(r.id),
  variantId: num(r.variant_id),
  salePrice: numOrNull(r.sale_price),
  takeoutDiscount: num(r.takeout_discount),
  costStore: num(r.cost_store),
  costTakeout: num(r.cost_takeout),
  detail: r.detail as SnapshotDetail,
  confirmed: r.confirmed === true,
  savedAt: String(r.saved_at ?? ''),
  savedByName: (r.saved_by_name as string | null) ?? null,
});

export const toPriceHistory = (r: Row): PriceHistory => ({
  id: num(r.id),
  price: num(r.price),
  vatIncluded: r.vat_included !== false,
  packQty: num(r.pack_qty),
  packUnit: r.pack_unit as Unit,
  gPerMl: numOrNull(r.g_per_ml),
  yieldRate: num(r.yield_rate) || 1,
  priceDate: (r.price_date as string | null) ?? null,
  replacedAt: String(r.replaced_at ?? ''),
  replacedByName: (r.replaced_by_name as string | null) ?? null,
});

const must = <T>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
};

export async function loadIngredients(svc: SupabaseClient): Promise<Ingredient[]> {
  const rows = must(await svc.from('menu_cost_ingredients').select('*').is('deleted_at', null).order('name', { ascending: true })) as Row[];
  return rows.map(toIngredient);
}

export async function loadPackSets(svc: SupabaseClient): Promise<PackSet[]> {
  const rows = must(await svc.from('menu_cost_pack_sets').select('*').is('deleted_at', null).order('id', { ascending: true })) as Row[];
  return rows.map(toPackSet);
}

export async function loadSettings(svc: SupabaseClient): Promise<Settings> {
  const r = must(await svc.from('menu_cost_settings').select('target_min, target_max, takeout_discount').eq('id', 1).maybeSingle()) as Row | null;
  return { targetMin: numOrNull(r?.target_min), targetMax: numOrNull(r?.target_max), takeoutDiscount: num(r?.takeout_discount) };
}

export async function loadBoard(svc: SupabaseClient): Promise<Board> {
  const [ingredients, packSets, settings, menuRes, variantRes] = await Promise.all([
    loadIngredients(svc),
    loadPackSets(svc),
    loadSettings(svc),
    svc.from('menu_cost_menus').select('*').is('deleted_at', null).order('updated_at', { ascending: false }),
    svc.from('menu_cost_variants').select('*').is('deleted_at', null).order('sort', { ascending: true }).order('id', { ascending: true }),
  ]);
  const menuRows = must(menuRes) as Row[];
  const variantRows = must(variantRes) as Row[];

  // 저장본은 변형마다 가장 최근 것과 개수만 쓴다. 저장본 한 줄이 작아 통째로 받아 묶는다(메뉴 수십 개 규모).
  const ids = variantRows.map((v) => num(v.id));
  const snapRows = ids.length
    ? (must(await svc.from('menu_cost_snapshots').select('*').in('variant_id', ids).order('saved_at', { ascending: false }).order('id', { ascending: false })) as Row[])
    : [];
  const latest = new Map<number, Snapshot>();
  const count = new Map<number, number>();
  for (const r of snapRows) {
    const vid = num(r.variant_id);
    if (!latest.has(vid)) latest.set(vid, toSnapshot(r));
    count.set(vid, (count.get(vid) ?? 0) + 1);
  }

  const variants: Variant[] = variantRows.map((v) => ({
    id: num(v.id),
    menuId: num(v.menu_id),
    name: String(v.name ?? ''),
    salePrice: numOrNull(v.sale_price),
    packSetId: numOrNull(v.pack_set_id),
    lines: linesOf(v.lines),
    latest: latest.get(num(v.id)) ?? null,
    snapshotCount: count.get(num(v.id)) ?? 0,
  }));

  const menus: Menu[] = menuRows.map((m) => ({
    id: num(m.id),
    name: String(m.name ?? ''),
    category: m.category as Menu['category'],
    status: m.status as Menu['status'],
    yieldCount: num(m.yield_count) || 1,
    note: String(m.note ?? ''),
    updatedAt: String(m.updated_at ?? ''),
    updatedByName: (m.updated_by_name as string | null) ?? null,
    variants: variants.filter((v) => v.menuId === num(m.id)),
  }));

  return { ingredients, packSets, menus, settings };
}

/** 저장본을 만들 수 없는 레시피 문제 — 400 으로 돌려준다. */
export class SnapshotProblem extends Error {}

/**
 * 레시피를 지금 재료 단가로 계산한다. 계산 못 하는 줄이 있으면(환산값 없음 · 지워진 재료) 문제 문구를 던진다 —
 * 틀린 숫자를 「그때 값」으로 굳히지 않기 위해, 저장하기 전에 먼저 부른다.
 */
export async function computeCost(svc: SupabaseClient, input: { menuId: number; lines: Line[]; packSetId: number | null }): Promise<VariantCost> {
  const [ingredients, packSets, menuRes] = await Promise.all([
    loadIngredients(svc),
    loadPackSets(svc),
    svc.from('menu_cost_menus').select('yield_count').eq('id', input.menuId).maybeSingle(),
  ]);
  const menu = must(menuRes) as Row | null;
  if (!menu) throw new SnapshotProblem('메뉴를 찾지 못했습니다.');
  const packSet = input.packSetId ? (packSets.find((p) => p.id === input.packSetId) ?? null) : null;
  if (input.packSetId && !packSet) throw new SnapshotProblem('포장 세트를 찾지 못했습니다.');
  const cost = costVariant({ lines: input.lines, packSet, yieldCount: num(menu.yield_count) || 1 }, indexIngredients(ingredients));
  if (cost.problems.length) throw new SnapshotProblem(cost.problems.join(' '));
  return cost;
}

/** 계산한 값을 저장본으로 남긴다. 포장 할인도 그때 설정값을 같이 굳힌다. */
export async function insertSnapshot(
  svc: SupabaseClient,
  variantId: number,
  salePrice: number | null,
  cost: VariantCost,
  byName: string,
): Promise<Snapshot> {
  const { takeoutDiscount } = await loadSettings(svc);
  const row = must(
    await svc
      .from('menu_cost_snapshots')
      .insert({ variant_id: variantId, sale_price: salePrice, takeout_discount: takeoutDiscount, cost_store: cost.costStore, cost_takeout: cost.costTakeout, detail: cost.detail, saved_by_name: byName })
      .select('*')
      .single(),
  ) as Row;
  return toSnapshot(row);
}

/** 변형 한 줄(지워지지 않은 것). */
export async function loadVariantRow(svc: SupabaseClient, id: number): Promise<{ id: number; menuId: number; salePrice: number | null; packSetId: number | null; lines: Line[]; name: string } | null> {
  const v = must(await svc.from('menu_cost_variants').select('*').eq('id', id).is('deleted_at', null).maybeSingle()) as Row | null;
  if (!v) return null;
  return { id: num(v.id), menuId: num(v.menu_id), salePrice: numOrNull(v.sale_price), packSetId: numOrNull(v.pack_set_id), lines: linesOf(v.lines), name: String(v.name ?? '') };
}

/** 그 재료를 쓰는 곳의 이름들 — 쓰이는 재료는 지우지 못하게 막는다. */
export async function usagesOf(svc: SupabaseClient, ingredientId: number): Promise<string[]> {
  const [ings, sets, vars] = await Promise.all([
    svc.from('menu_cost_ingredients').select('name, lines').is('deleted_at', null).eq('kind', 'make'),
    svc.from('menu_cost_pack_sets').select('name, lines').is('deleted_at', null),
    svc.from('menu_cost_variants').select('name, lines, menu_id').is('deleted_at', null),
  ]);
  const uses = (r: Row) => linesOf(r.lines).some((l) => l.ingredientId === ingredientId);
  const out: string[] = [];
  for (const r of (must(ings) as Row[]).filter(uses)) out.push(`만드는 재료 '${r.name}'`);
  for (const r of (must(sets) as Row[]).filter(uses)) out.push(`포장 세트 '${r.name}'`);
  const used = (must(vars) as Row[]).filter(uses);
  if (used.length) {
    const menus = must(await svc.from('menu_cost_menus').select('id, name').is('deleted_at', null).in('id', used.map((r) => num(r.menu_id)))) as Row[];
    for (const m of menus) out.push(`메뉴 '${m.name}'`);
  }
  return out;
}

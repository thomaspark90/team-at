import type { CostedLine, Ingredient, Line, PackSet, Settings, SnapshotDetail, Unit } from './types';
import { UNIT_LABEL } from './types';

// 메뉴 원가 계산(순수). 여기가 틀리면 원가율이 조용히 틀어지므로 tests/menu-cost-calc.test.ts 로 고정한다.
//   · 금액은 모두 원, VAT 포함 기준. 구매가가 VAT 별도인 재료는 10% 를 더해 맞춘다.
//   · 단가 = 구매가(VAT 포함) ÷ (구매 용량 × 수율). 수율 0.7 이면 산 양의 70% 만 쓸 수 있다는 뜻이라 단가가 오른다.
//   · 만드는 재료 단가 = 들어간 재료비 합 ÷ (완성량 × 수율). 만드는 재료 안에 만드는 재료는 넣을 수 없다(깊이 1단).
//   · g ↔ ml 는 그 재료의 환산값(1ml = 몇 g)이 있을 때만 바꾼다. 없으면 1:1 로 치지 않고 문제로 알린다.

export const VAT_RATE = 0.1;

export type IngredientMap = Map<number, Ingredient>;
export const indexIngredients = (list: Ingredient[]): IngredientMap => new Map(list.map((i) => [i.id, i]));

/** 구매가를 VAT 포함으로 맞춘 값(원). */
export const priceWithVat = (ing: Pick<Ingredient, 'price' | 'vatIncluded'>): number =>
  ing.vatIncluded ? ing.price : ing.price * (1 + VAT_RATE);

/** 사용량을 그 재료의 기준 단위로 바꾼다. 바꿀 수 없으면 null. */
export function toBaseQty(qty: number, unit: Unit, ing: Pick<Ingredient, 'packUnit' | 'gPerMl'>): number | null {
  if (unit === ing.packUnit) return qty;
  if (!ing.gPerMl || unit === 'ea' || ing.packUnit === 'ea') return null;
  return unit === 'ml' ? qty * ing.gPerMl : qty / ing.gPerMl; // ml → g / g → ml
}

/** 그 재료에 적을 수 있는 단위 — 기준 단위, 환산값이 있으면 g · ml 둘 다. */
export function usableUnits(ing: Pick<Ingredient, 'packUnit' | 'gPerMl'>): Unit[] {
  if (ing.packUnit === 'ea' || !ing.gPerMl) return [ing.packUnit];
  return ing.packUnit === 'g' ? ['g', 'ml'] : ['ml', 'g'];
}

type Priced = { ok: true; value: number } | { ok: false; problem: string };

/** 기준 단위 1 당 단가(원, VAT 포함, 수율 반영). */
export function unitPrice(ing: Ingredient, byId: IngredientMap): Priced {
  const usable = ing.packQty * ing.yieldRate;
  if (!(usable > 0)) return { ok: false, problem: `'${ing.name}'의 용량이 비어 있습니다.` };
  if (ing.kind === 'buy') return { ok: true, value: priceWithVat(ing) / usable };
  if (!ing.lines.length) return { ok: false, problem: `'${ing.name}'의 만드는 레시피가 비어 있습니다.` };
  let sum = 0;
  for (const l of ing.lines) {
    const part = byId.get(l.ingredientId);
    if (!part) return { ok: false, problem: `'${ing.name}'에 지워진 재료가 들어 있습니다.` };
    if (part.kind !== 'buy') return { ok: false, problem: `'${ing.name}'에 만드는 재료('${part.name}')가 들어 있습니다. 사는 재료만 넣을 수 있습니다.` };
    const c = lineCost(l, part, byId);
    if (!c.ok) return c;
    sum += c.value.cost;
  }
  return { ok: true, value: sum / usable };
}

function lineCost(l: Line, ing: Ingredient, byId: IngredientMap): { ok: true; value: CostedLine } | { ok: false; problem: string } {
  const base = toBaseQty(l.qty, l.unit, ing);
  if (base === null)
    return {
      ok: false,
      problem:
        ing.packUnit === 'ea' || l.unit === 'ea'
          ? `'${ing.name}'은 ${UNIT_LABEL[ing.packUnit]} 단위 재료라 ${UNIT_LABEL[l.unit]} 로 적을 수 없습니다.`
          : `'${ing.name}'은 ${UNIT_LABEL[ing.packUnit]} 단위 재료입니다. ${UNIT_LABEL[l.unit]} 로 적으려면 재료표에 환산값(1ml = 몇 g)을 먼저 넣어 주세요.`,
    };
  const p = unitPrice(ing, byId);
  if (!p.ok) return p;
  return {
    ok: true,
    value: { ingredientId: ing.id, name: ing.name, qty: l.qty, unit: l.unit, baseUnit: ing.packUnit, unitPrice: p.value, cost: base * p.value },
  };
}

/** 레시피 줄들을 금액으로. 계산 못 한 줄은 빼고 문제 문구로 돌려준다. */
export function costLines(lines: Line[], byId: IngredientMap): { lines: CostedLine[]; problems: string[] } {
  const out: CostedLine[] = [];
  const problems: string[] = [];
  for (const l of lines) {
    const ing = byId.get(l.ingredientId);
    if (!ing) {
      problems.push('지워진 재료가 레시피에 들어 있습니다.');
      continue;
    }
    if (!(l.qty >= 0)) {
      problems.push(`'${ing.name}'의 사용량을 확인해 주세요.`);
      continue;
    }
    const c = lineCost(l, ing, byId);
    if (c.ok) out.push(c.value);
    else problems.push(c.problem);
  }
  return { lines: out, problems: Array.from(new Set(problems)) };
}

export const sumCost = (lines: CostedLine[]): number => lines.reduce((s, l) => s + l.cost, 0);

export interface VariantCost {
  detail: SnapshotDetail;
  costStore: number; // 매장 기준 — 한 개(한 잔)의 재료비
  costTakeout: number; // 포장 기준 — 매장 기준 + 포장 세트
  problems: string[];
}

/**
 * 변형 하나의 재료비.
 * 레시피는 「한 번 만드는 양」 기준이라 완성 수량으로 나누고, 포장 세트는 한 개마다 붙으므로 나눈 뒤에 더한다.
 */
export function costVariant(
  input: { lines: Line[]; packSet: PackSet | null; yieldCount: number },
  byId: IngredientMap,
): VariantCost {
  const recipe = costLines(input.lines, byId);
  const pack = input.packSet ? costLines(input.packSet.lines, byId) : { lines: [], problems: [] };
  const yieldCount = input.yieldCount > 0 ? input.yieldCount : 1;
  const costStore = sumCost(recipe.lines) / yieldCount;
  return {
    detail: { yieldCount, lines: recipe.lines, packSetName: input.packSet?.name ?? null, packLines: pack.lines },
    costStore,
    costTakeout: costStore + sumCost(pack.lines),
    problems: Array.from(new Set([...recipe.problems, ...pack.problems])),
  };
}

/** 포장 판매가 = 매장(홀) 판매가 − 포장 할인. 매장 판매가가 없으면 null, 할인이 더 크면 0. */
export const takeoutPrice = (salePrice: number | null | undefined, discount: number): number | null =>
  salePrice && salePrice > 0 ? Math.max(salePrice - (discount > 0 ? discount : 0), 0) : null;

/** 원가율 = 재료비 ÷ 판매가(둘 다 VAT 포함). 판매가가 없으면 null. 매장은 매장 재료비 ÷ 매장 판매가, 포장은 포장 재료비 ÷ 포장 판매가. */
export const costRate = (cost: number, salePrice: number | null | undefined): number | null =>
  salePrice && salePrice > 0 ? cost / salePrice : null;

const ceil500 = (n: number) => Math.ceil(n / 500) * 500;

/**
 * 목표 원가율 범위로 본 권장 매장 판매가(원, VAT 포함, 500원 단위 올림). 범위가 없으면 null.
 * cost 는 포장 기준 재료비 — 포장 판매가가 목표에 들도록 잡고 포장 할인만큼 더해 매장 판매가로 돌려준다.
 */
export function suggestedRange(cost: number, s: Settings): { low: number; high: number } | null {
  if (!s.targetMin || !s.targetMax || !(cost > 0)) return null;
  const d = s.takeoutDiscount > 0 ? s.takeoutDiscount : 0;
  // 원가율이 높을수록 판매가는 낮다 — 낮은 값은 목표 위 끝으로, 높은 값은 목표 아래 끝으로 나눈다.
  return { low: ceil500(cost / s.targetMax + d), high: ceil500(cost / s.targetMin + d) };
}

/** 원가율이 목표 범위 안인지 — 범위가 없거나 원가율이 없으면 null. */
export function rateVerdict(rate: number | null, s: Settings): 'in' | 'over' | 'under' | null {
  if (rate === null || !s.targetMin || !s.targetMax) return null;
  if (rate > s.targetMax) return 'over';
  if (rate < s.targetMin) return 'under';
  return 'in';
}

/** 저장본과 지금 값이 달라졌는지 — 1원 미만 차이는 같은 것으로 본다. */
export const differs = (saved: number, now: number): boolean => Math.abs(saved - now) >= 1;

/** 레시피 줄 입력값 정리 — 모양이 틀린 줄은 버리지 않고 오류로 알린다. */
export function cleanLines(v: unknown): Line[] | string {
  if (!Array.isArray(v)) return '레시피가 올바르지 않습니다.';
  if (v.length > 60) return '레시피 줄이 너무 많습니다.';
  const out: Line[] = [];
  for (const raw of v) {
    const r = raw as { ingredientId?: unknown; qty?: unknown; unit?: unknown };
    const id = Number(r?.ingredientId);
    const qty = Number(r?.qty);
    if (!Number.isInteger(id) || id <= 0) return '재료를 골라 주세요.';
    if (!Number.isFinite(qty) || qty < 0) return '사용량은 0 이상의 숫자로 적어 주세요.';
    if (r.unit !== 'g' && r.unit !== 'ml' && r.unit !== 'ea') return '단위가 올바르지 않습니다.';
    out.push({ ingredientId: id, qty, unit: r.unit });
  }
  return out;
}

import { toBaseQty } from '@/lib/menu-cost/calc';
import type { Ingredient, Line, Unit } from '@/lib/menu-cost/types';

// 메뉴 원가 화면 공통 표기 · 입력 변환. 금액은 원(VAT 포함).

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
export const pct = (r: number | null) => (r === null ? '—' : `${(r * 100).toFixed(1)}%`);
export const jsonInit = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const trim = (n: number) => String(Math.round(n * 1000) / 1000);

/** 양 표기 — 1,000 이상은 kg · L 로. */
export function qtyText(qty: number, unit: Unit): string {
  if (unit === 'ea') return `${trim(qty)}개`;
  if (qty >= 1000) return `${trim(qty / 1000)}${unit === 'g' ? 'kg' : 'L'}`;
  return `${trim(qty)}${unit}`;
}

/** 단가 표기 — 무게 · 부피는 100 단위당, 개수는 개당. */
export function unitPriceText(perBase: number, unit: Unit): string {
  if (unit === 'ea') return `개당 ${won(perBase)}`;
  return `100${unit}당 ${won(perBase * 100)}`;
}

/** 저장 시각 → 'YYYY.MM.DD'(한국 시간). */
export function dateText(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10).replace(/-/g, '.');
}

export const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

// ---- 레시피 줄 입력 ----

/** 입력 중인 레시피 한 줄 — 숫자를 글자로 들고 있다가 저장할 때 바꾼다. */
export interface DraftLine {
  ingredientId: number | null;
  qty: string;
  unit: Unit;
}

export const toDraft = (lines: Line[]): DraftLine[] => lines.map((l) => ({ ingredientId: l.ingredientId, qty: String(l.qty), unit: l.unit }));

/** 입력 줄 → 저장할 줄. 재료를 안 고른 빈 줄은 뺀다. 숫자가 틀리면 문구(string). */
export function fromDraft(draft: DraftLine[]): Line[] | string {
  const out: Line[] = [];
  for (const d of draft) {
    if (d.ingredientId === null && !d.qty.trim()) continue;
    if (d.ingredientId === null) return '재료를 고르지 않은 줄이 있습니다.';
    const qty = Number(d.qty);
    if (!d.qty.trim() || !Number.isFinite(qty) || qty < 0) return '사용량을 숫자로 적어 주세요.';
    out.push({ ingredientId: d.ingredientId, qty, unit: d.unit });
  }
  return out;
}

/** 계산에 쓸 수 있는 줄만 — 입력 도중의 미리보기용. */
export const previewLines = (draft: DraftLine[]): Line[] =>
  draft.flatMap((d) => {
    const qty = Number(d.qty);
    return d.ingredientId !== null && d.qty.trim() && Number.isFinite(qty) && qty >= 0 ? [{ ingredientId: d.ingredientId, qty, unit: d.unit }] : [];
  });

/** 그 재료에 그 단위로 적을 수 있는지. */
export const unitFits = (ing: Ingredient, unit: Unit) => toBaseQty(1, unit, ing) !== null;

// ---- 용량 입력(kg · L 를 g · ml 로) ----

export type PackChoice = 'g' | 'kg' | 'ml' | 'L' | 'ea';
export const PACK_LABEL: Record<PackChoice, string> = { g: 'g', kg: 'kg', ml: 'ml', L: 'L', ea: '개' };

export function toPackChoice(qty: number, unit: Unit): { qty: string; unit: PackChoice } {
  if (unit === 'ea') return { qty: trim(qty), unit: 'ea' };
  const big = qty >= 1000;
  return { qty: trim(big ? qty / 1000 : qty), unit: unit === 'g' ? (big ? 'kg' : 'g') : big ? 'L' : 'ml' };
}

export function fromPackChoice(qty: string, unit: PackChoice): { packQty: number; packUnit: Unit } | null {
  const q = Number(qty);
  if (!qty.trim() || !(q > 0)) return null;
  if (unit === 'ea') return { packQty: q, packUnit: 'ea' };
  const base: Unit = unit === 'g' || unit === 'kg' ? 'g' : 'ml';
  return { packQty: unit === 'kg' || unit === 'L' ? q * 1000 : q, packUnit: base };
}

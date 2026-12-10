import type { PurchaseRecord } from '@/lib/types';
import { VAT, costPerCup } from '@/lib/pricing';

// 선물 원두 · 라인업 코멘트 (2026-12-10 대표 지시).
// - 선물(gift): 판매 상품이 아닌 원두 — 판매가 책정 대기·원두카드 요청 흐름에서 빠진다. 바리스타는 라인업에서 편하게 맛본다.
// - 라인업 코멘트(boardMemo): 레시피 보드 라인업에서 원두명과 '로스팅 MM.DD' 사이에 작게 보이는 대표 코멘트(예: 선물).
// 발주 입력란에서 처음 적고, 이미 등록한 원두는 수령 창에서 고친다.

export const BOARD_MEMO_MAX = 40;
export const GIFT_MEMO = '선물'; // 선물을 체크했는데 코멘트가 비어 있으면 채우는 기본 문구

/** 입력값 → 저장값. 공백 정리·길이 제한, 비면 undefined */
export function cleanBoardMemo(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim().replace(/\s+/g, ' ').slice(0, BOARD_MEMO_MAX);
  return s || undefined;
}

export const isGift = (p: Pick<PurchaseRecord, 'gift'> | null | undefined) => !!p?.gift;

// 내부 소진용(2026-12-10 대표 지시) — 판매하지 않는 원두. 선물은 내부 소진용의 한 종류다.
// 판매가 책정 화면 대신 원두(봉투) 시장 판매가를 적어 두고, 매입가가 그 판매가의 몇 %인지 · 잔당 얼마인지 본다.
export const INTERNAL_MEMO = '내부 소진용';
export const isInternal = (p: Pick<PurchaseRecord, 'gift' | 'internal'> | null | undefined) => !!(p?.internal || p?.gift);

/** 판매가 책정 대기인지 — 미책정 · X로 숨기지 않음 · 내부 소진용(선물 포함) 아님 */
export const needsPrice = (p: Pick<PurchaseRecord, 'chosenPrice' | 'priceDismissed' | 'gift' | 'internal'>) =>
  p.chosenPrice == null && !p.priceDismissed && !isInternal(p);

/** 라인업 · 아카이브에 보일 코멘트 — 직접 쓴 코멘트 > 선물 > 내부 소진용 */
export const boardMemoOf = (p: Pick<PurchaseRecord, 'boardMemo' | 'gift' | 'internal'>) =>
  p.boardMemo || (p.gift ? GIFT_MEMO : p.internal ? INTERNAL_MEMO : '');

/** 내부 소진용 재료비 — 매입가(VAT 포함 환산)가 원두 판매가의 몇 %인지 + 잔당 금액(같은 용량 · 같은 도징 기준) */
export function internalCost(
  rec: Pick<PurchaseRecord, 'purchasePrice' | 'settings'>,
  bagPrice: number,
  doseG: number
): { buyGross: number; cupBuy: number; cupBag: number; ratio: number | null } {
  const s = { ...rec.settings, doseG };
  const buyGross = s.vatIncluded ? rec.purchasePrice : rec.purchasePrice * VAT;
  return {
    buyGross,
    cupBuy: costPerCup(rec.purchasePrice, s),
    cupBag: costPerCup(bagPrice, { ...s, vatIncluded: true }),
    ratio: bagPrice > 0 ? buyGross / bagPrice : null,
  };
}

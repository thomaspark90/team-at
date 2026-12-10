import type { PurchaseRecord } from '@/lib/types';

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

/** 판매가 책정 대기인지 — 미책정 · X로 숨기지 않음 · 선물 아님 */
export const needsPrice = (p: Pick<PurchaseRecord, 'chosenPrice' | 'priceDismissed' | 'gift'>) =>
  p.chosenPrice == null && !p.priceDismissed && !p.gift;

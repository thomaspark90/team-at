'use client';

import { BOARD_MEMO_MAX, GIFT_MEMO } from '@/lib/garden/gift';

// 라인업 코멘트 + 선물 원두 체크 — 발주 입력란과 수령 창이 같이 쓴다 (2026-12-10 대표 지시).
// 코멘트는 레시피 보드 라인업에서 원두명과 로스팅일 사이에 보인다. 선물을 켜면 판매가 책정·원두카드 요청에서 빠지고,
// 코멘트가 비어 있으면 '선물'을 채운다(끄면 그 기본 문구만 지운다 — 직접 쓴 코멘트는 그대로).

export default function GiftMemoFields({
  memo,
  gift,
  onMemo,
  onGift,
}: {
  memo: string;
  gift: boolean;
  onMemo: (v: string) => void;
  onGift: (v: boolean) => void;
}) {
  const toggleGift = (on: boolean) => {
    onGift(on);
    if (on && !memo.trim()) onMemo(GIFT_MEMO);
    if (!on && memo.trim() === GIFT_MEMO) onMemo('');
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}>
        <input
          value={memo}
          onChange={(e) => onMemo(e.target.value)}
          maxLength={BOARD_MEMO_MAX}
          placeholder="라인업 코멘트 (선택 — 예: 선물, 편하게 맛보세요)"
          className="ta-input"
          style={{ flex: 1, minWidth: 0 }}
        />
        <label className="text-body text-foreground" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, cursor: 'pointer' }}>
          <input type="checkbox" checked={gift} onChange={(e) => toggleGift(e.target.checked)} />
          선물
        </label>
      </div>
      <span className="text-caption text-muted-foreground">
        {gift
          ? '선물 원두 — 판매가 책정 · 원두카드 요청에서 빠져요. 코멘트는 레시피 보드에서 원두명 옆에 보여요'
          : '코멘트는 레시피 보드 라인업에서 원두명 옆에 보여요'}
      </span>
    </div>
  );
}

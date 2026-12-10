'use client';

import { useEffect, useState } from 'react';
import type { PurchaseRecord } from '@/lib/types';
import { internalCost, isGift } from '@/lib/garden/gift';

// 내부 소진용 원두의 '판매가' 자리 (2026-12-10 대표 지시) — 판매가 책정 대신 원두(봉투) 시장 판매가를 적고,
// 매입가가 그 판매가의 몇 %인지 · 잔당 얼마인지 본다. 계산은 lib/garden/gift.ts 의 internalCost.
// 금액은 VAT 포함, 용량은 이 발주의 용량(settings.capacityG), 잔당은 ICE·HOT 평균 도징 기준.

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;

export default function InternalPricing({
  rec,
  doseG,
  editable,
  busy,
  onBagPrice,
  onToSale,
}: {
  rec: PurchaseRecord;
  doseG: number;
  editable: boolean;
  busy: boolean;
  onBagPrice: (v: number | null) => void;
  onToSale: () => void;
}) {
  const [draft, setDraft] = useState(rec.bagPrice ? String(rec.bagPrice) : '');
  useEffect(() => setDraft(rec.bagPrice ? String(rec.bagPrice) : ''), [rec.bagPrice]);
  const cap = rec.settings.capacityG;
  const bag = rec.bagPrice ?? null;
  const c = internalCost(rec, bag ?? 0, doseG);
  const n = Number(draft.replace(/[^\d]/g, ''));
  const changed = (n || null) !== bag;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px 18px', flexWrap: 'wrap' }}>
        <span className="font-medium text-foreground">{isGift(rec) ? '내부 소진용 · 선물' : '내부 소진용'}</span>
        <span className="text-caption text-muted-foreground">판매가 책정 없이 직원이 소진해요</span>
        {editable && (
          <button onClick={onToSale} disabled={busy} className="fc-txt" style={{ marginLeft: 'auto' }}>
            판매용으로 되돌리기
          </button>
        )}
      </div>

      {editable && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="text-muted-foreground">원두 판매가 ({cap}g · VAT 포함)</span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            inputMode="numeric"
            placeholder="예: 28000"
            className="ta-input tabular"
            style={{ width: 120 }}
          />
          <span>원</span>
          <button className="ta-btn" style={{ height: 36 }} disabled={busy || !changed} onClick={() => onBagPrice(n > 0 ? n : null)}>
            저장
          </button>
        </label>
      )}

      {/* 검산할 수 있게 식을 그대로 보여준다 */}
      <span className="tabular text-muted-foreground" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {bag ? (
          <>
            <span>
              매입 {won(c.buyGross)} ÷ 원두 판매가 {won(bag)} = <strong className="text-foreground">{((c.ratio ?? 0) * 100).toFixed(1)}%</strong>
              {' '}({cap}g · VAT 포함{rec.settings.vatIncluded ? '' : ' — 매입가 ×1.1 환산'})
            </span>
            <span>
              잔당 재료비 {won(c.cupBuy)} · 판매가 기준 잔당 {won(c.cupBag)} ({doseG}g 기준)
            </span>
          </>
        ) : (
          <span>
            잔당 재료비 {won(c.cupBuy)} ({doseG}g 기준){editable ? ' · 원두 판매가를 적으면 매입가 비율이 나와요' : ''}
          </span>
        )}
      </span>
    </div>
  );
}

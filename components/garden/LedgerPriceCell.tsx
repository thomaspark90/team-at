'use client';

import { useState } from 'react';
import type { PurchaseRecord } from '@/lib/types';
import { PRICE_UNIT } from '@/lib/pricing';
import { toast } from '@/components/Toast';

// 필터커피 목록의 판매가 칸 — 숫자를 누르면 그 자리에서 수정(2026-11-03 대표 요청).
// 원두별 판매가 하나(ICE·HOT 공통). 저장은 판매가 설정 화면과 같은 PATCH /api/purchases { id, chosenPrice } —
// 서버가 500원 단위·saleprice 탭 권한을 검증하고, 실제 배수(판매가÷재료비)도 함께 기록한다.
// 저장은 [저장] 버튼 또는 Enter — 태블릿·폰 숫자 키패드에는 Enter 가 없어 버튼을 둔다(2026-12-17). 바깥을 눌러도 입력은 남는다.
// 수정 권한이 없거나 발주 기록이 없으면 숫자만 보여준다.

const num = (n: number) => Math.round(n).toLocaleString('ko-KR');

export default function LedgerPriceCell({
  purchaseId,
  price,
  canEdit,
  onSaved,
}: {
  purchaseId: string | null;
  price: number | null;
  canEdit: boolean;
  onSaved: (rec: PurchaseRecord) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const label = price != null ? num(price) : <span className="text-muted-foreground">미책정</span>;
  if (!canEdit || !purchaseId) return <>{label}</>;

  const start = (e: React.MouseEvent) => {
    e.stopPropagation(); // 줄 펼침과 분리
    setDraft(price != null ? String(price) : '');
    setEditing(true);
  };

  const save = async () => {
    if (busy) return;
    const value = Number(draft.replace(/[^\d]/g, ''));
    if (value === price) return setEditing(false);
    if (!value || value % PRICE_UNIT !== 0) {
      toast(`판매가는 ${PRICE_UNIT}원 단위로 입력해 주세요.`, 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/purchases', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: purchaseId, chosenPrice: value }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? '판매가 저장에 실패했어요.');
      onSaved(j);
      setEditing(false);
      toast(`판매가 ${num(value)}원으로 저장했어요.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : '판매가 저장에 실패했어요.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <button
        onClick={start}
        title="눌러서 판매가 수정 (VAT 포함, 500원 단위)"
        className="rounded-md text-foreground"
        style={{ background: 'none', border: 'none', cursor: 'text', padding: '2px 4px', margin: '-2px -4px', font: 'inherit' }}
      >
        {label}
      </button>
    );
  }

  return (
    <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <input
        autoFocus
        inputMode="numeric"
        value={draft}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save();
          if (e.key === 'Escape') setEditing(false);
        }}
        placeholder="예: 7000"
        className="ta-input tabular h-auto text-body"
        style={{ width: 84, padding: '2px 6px', textAlign: 'right' }}
        aria-label="판매가(원, VAT 포함, 500원 단위)"
      />
      <button onClick={save} disabled={busy} className="fc-txt on" style={{ minHeight: 40 }}>
        {busy ? '…' : '저장'}
      </button>
      <button onClick={() => setEditing(false)} disabled={busy} className="fc-txt" style={{ minHeight: 40 }}>
        취소
      </button>
    </span>
  );
}

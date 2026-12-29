'use client';

import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BoardCard } from '@/lib/garden/board';
import type { ReceiveTarget } from '@/lib/garden/receive';
import BeanReceiveDialog from './BeanReceiveDialog';
import BeanReceivePicker from './BeanReceivePicker';

// 필터커피 화면 하단 고정 버튼 묶음(.fc-dock)의 [원두 수령] — 가든 홈에 있던 버튼을 옮겨 왔다(2026-12-29 대표 지시 — 홈이 복잡해서).
// 지점 선택 → 받은 봉투 촬영 → 영문명 확정 → 원두카드 요청. 수령 담당에게만 보인다.
// 수령 창은 body 로 포털한다 — 하단 묶음(.fc-dock)에 transform 이 걸려 있어 그 안에 두면 화면 전체를 덮지 못한다.
// 수령 대기 발주와 권한은 홈과 같은 곳(/api/garden-board)에서 받는다 — 판정을 두 군데에 두지 않으려고.
export default function BeanReceiveFab({ onSaved }: { onSaved?: () => void }) {
  const [canReceive, setCanReceive] = useState(false);
  const [targets, setTargets] = useState<ReceiveTarget[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  // 수령 창에 올린 발주(+ 봉투를 먼저 찍었으면 읽은 값)
  const [receiving, setReceiving] = useState<{ target: ReceiveTarget; initial?: { beanEn?: string | null; roastDate?: string | null } } | null>(null);

  const load = useCallback(() => {
    fetch('/api/garden-board?scope=garden', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        setCanReceive(j?.canReceive === true);
        const cards: BoardCard[] = Array.isArray(j?.cards) ? j.cards : [];
        setTargets(cards.flatMap((c) => (c.receive ? [c.receive] : [])));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!canReceive) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setPickerOpen(true)}
        className="fc-fab text-body"
        title="지점 선택 → 받은 봉투 촬영 → 영문명 확정 → 원두카드 요청"
      >
        <span><span className="hidden sm:inline">원두 </span>수령</span>
        {targets.length > 0 && <span className="tabular" style={{ opacity: 0.7 }}>{targets.length}</span>}
      </button>
      {pickerOpen &&
        !receiving &&
        createPortal(
          <BeanReceivePicker
            targets={targets}
            onClose={() => setPickerOpen(false)}
            onPick={(target, initial) => setReceiving({ target, initial })}
          />,
          document.body,
        )}
      {receiving &&
        createPortal(
          <BeanReceiveDialog
            key={receiving.target.id}
            record={receiving.target}
            initial={receiving.initial}
            onClose={() => {
              setReceiving(null);
              setPickerOpen(false);
            }}
            onSaved={() => {
              load();
              onSaved?.();
            }}
          />,
          document.body,
        )}
    </>
  );
}

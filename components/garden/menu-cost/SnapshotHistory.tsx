'use client';

import { useEffect, useState } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';
import { costRate, takeoutPrice } from '@/lib/menu-cost/calc';
import { UNIT_LABEL, type Snapshot } from '@/lib/menu-cost/types';
import { API } from './api';
import { dateText, pct, unitPriceText, won } from './format';

// 저장본 이력 — 저장할 때마다 남은 그때의 값. 줄을 펼치면 재료별 단가 · 사용량 · 금액.

export default function SnapshotHistory({ variantId, reloadKey }: { variantId: number; reloadKey: number }) {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    fetch(`${API}/snapshots?variantId=${variantId}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setList(j?.snapshots ?? []))
      .catch(() => setList([]));
  }, [variantId, reloadKey]);

  if (list === null) return <p className="mt-2 text-body text-muted-foreground">불러오는 중</p>;
  if (!list.length) return <p className="mt-2 text-body text-muted-foreground">저장한 적이 없습니다.</p>;
  return (
    <ul className="mt-2">
      {list.map((s) => {
        const isOpen = openId === s.id;
        return (
          <li key={s.id} className="border-t border-border">
            <button type="button" className="flex min-h-12 w-full flex-wrap items-center gap-x-4 gap-y-1 text-left" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : s.id)}>
              <span className="w-28 text-body tabular">{dateText(s.savedAt)}</span>
              <span className="min-w-0 flex-1 text-body tabular">
                포장 {won(s.costTakeout)} · 매장 {won(s.costStore)}
                <span className="ml-2 text-muted-foreground">
                  판매가 {s.salePrice ? won(s.salePrice) : '미정'} · 원가율 매장 {pct(costRate(s.costStore, s.salePrice))} · 포장 {pct(costRate(s.costTakeout, takeoutPrice(s.salePrice, s.takeoutDiscount)))}
                </span>
              </span>
              {s.confirmed && <span className="text-caption ta-tone-ok">확정</span>}
              <span className="text-caption text-muted-foreground">{s.savedByName}</span>
              <Chevron open={isOpen} className="text-muted-foreground" />
            </button>
            {isOpen && (
              <table className="mb-3 w-full text-body">
                <thead>
                  <tr className="border-b border-foreground text-caption text-muted-foreground">
                    <th className="py-2 text-left font-normal">재료</th>
                    <th className="py-2 text-right font-normal">사용량</th>
                    <th className="py-2 text-right font-normal">그때 단가</th>
                    <th className="py-2 text-right font-normal">금액</th>
                  </tr>
                </thead>
                <tbody>
                  {[...s.detail.lines, ...s.detail.packLines].map((l, i) => (
                    <tr key={i} className="border-t border-border">
                      <td className="py-2">
                        {l.name}
                        {i >= s.detail.lines.length && <span className="ml-2 text-caption text-muted-foreground">포장</span>}
                      </td>
                      <td className="py-2 text-right tabular">
                        {l.qty}
                        {UNIT_LABEL[l.unit]}
                      </td>
                      <td className="py-2 text-right tabular text-muted-foreground">{unitPriceText(l.unitPrice, l.baseUnit)}</td>
                      <td className="py-2 text-right tabular">{won(l.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {isOpen && s.detail.yieldCount !== 1 && (
              <p className="mb-3 text-caption text-muted-foreground">레시피 금액 합을 완성 수량 {s.detail.yieldCount}개로 나눈 값이 매장 기준 재료비입니다.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

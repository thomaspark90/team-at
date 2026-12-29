'use client';

import { useState } from 'react';
import PillTabs from '@/components/garden/checklist/PillTabs';
import Dock from '@/components/ui/Dock';
import { costRate, costVariant, differs, rateVerdict, takeoutPrice, type IngredientMap } from '@/lib/menu-cost/calc';
import { CATEGORY_LABEL, STATUS_LABEL, type Menu, type PackSet, type Settings } from '@/lib/menu-cost/types';
import NewMenuForm from './NewMenuForm';
import type { Send } from './api';
import { dateText, pct, won } from './format';

// 메뉴 목록 — 변형마다 한 줄. 숫자는 가장 최근 저장본(저장 당시 값)이고, 그 뒤 재료 단가가 바뀐 줄에는 「단가 변동」이 붙는다.
// 재료비는 포장 기준(원, VAT 포함) — 더 높은 쪽을 대표 숫자로 본다. 판매가는 매장(홀) 기준, 원가율은 매장 · 포장을 나란히 적는다.
// 포장 원가율 = 포장 재료비 ÷ (매장 판매가 − 저장 당시 포장 할인). 목표 범위 판정은 포장 원가율로 한다.

type View = 'active' | 'archived';

export default function MenuList({
  menus,
  packSets,
  byId,
  settings,
  send,
  onOpen,
}: {
  menus: Menu[];
  packSets: PackSet[];
  byId: IngredientMap;
  settings: Settings;
  send: Send;
  onOpen: (id: number) => void;
}) {
  const [view, setView] = useState<View>('active');
  const [adding, setAdding] = useState(false);
  const shown = menus.filter((m) => (view === 'archived' ? m.status === 'archived' : m.status !== 'archived'));
  const archived = menus.filter((m) => m.status === 'archived').length;

  return (
    <div className="space-y-8">
      {adding && (
        <NewMenuForm
          onCancel={() => setAdding(false)}
          onCreate={async (body) => {
            const r = await send('/menus', 'POST', body);
            if (!r) return false;
            setAdding(false);
            onOpen(Number(r.id));
            return true;
          }}
        />
      )}
      <section className="ta-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-body font-medium">메뉴 {shown.length}</h3>
          <PillTabs<View>
            ariaLabel="메뉴 상태"
            value={view}
            onSelect={setView}
            items={[
              { id: 'active', label: '검토 중 · 확정' },
              { id: 'archived', label: `보관 ${archived}` },
            ]}
          />
        </div>
        {shown.length === 0 ? (
          <p className="mt-3 text-body text-muted-foreground">없음</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[720px] text-body">
              <thead>
                <tr className="border-b border-foreground text-caption text-muted-foreground">
                  <th className="py-2 text-left font-normal">메뉴</th>
                  <th className="py-2 text-left font-normal">변형</th>
                  <th className="py-2 text-right font-normal">재료비 (포장 기준, 원)</th>
                  <th className="py-2 text-right font-normal">판매가 (매장, 원)</th>
                  <th className="py-2 text-right font-normal">원가율 (매장 · 포장)</th>
                  <th className="py-2 pl-4 text-left font-normal">상태</th>
                  <th className="py-2 text-right font-normal">저장</th>
                </tr>
              </thead>
              <tbody>
                {shown.flatMap((m) =>
                  m.variants.map((v, i) => {
                    const s = v.latest;
                    const now = costVariant({ lines: v.lines, packSet: packSets.find((p) => p.id === v.packSetId) ?? null, yieldCount: m.yieldCount }, byId);
                    const stale = s !== null && !now.problems.length && differs(s.costTakeout, now.costTakeout);
                    const rate = s ? costRate(s.costTakeout, takeoutPrice(s.salePrice, s.takeoutDiscount)) : null;
                    const rateStore = s ? costRate(s.costStore, s.salePrice) : null;
                    const verdict = rateVerdict(rate, settings);
                    return (
                      <tr key={v.id} className="cursor-pointer border-t border-border hover:bg-muted/40" onClick={() => onOpen(m.id)}>
                        <td className="py-2.5">
                          {i === 0 && (
                            <>
                              {m.name}
                              <span className="ml-2 text-caption text-muted-foreground">{CATEGORY_LABEL[m.category]}</span>
                            </>
                          )}
                        </td>
                        <td className="py-2.5">{v.name || '—'}</td>
                        <td className="py-2.5 text-right tabular">
                          {stale && <span className="mr-2 text-caption ta-tone-warn">단가 변동</span>}
                          {now.problems.length > 0 && <span className="mr-2 text-caption ta-tone-bad">확인 필요</span>}
                          {s ? Math.round(s.costTakeout).toLocaleString('ko-KR') : '—'}
                        </td>
                        <td className="py-2.5 text-right tabular">{s?.salePrice ? s.salePrice.toLocaleString('ko-KR') : '—'}</td>
                        <td className="py-2.5 text-right tabular">
                          {verdict === 'over' && <span className="mr-2 text-caption ta-tone-bad">높음</span>}
                          {verdict === 'under' && <span className="mr-2 text-caption ta-tone-info">낮음</span>}
                          {pct(rateStore)} · {pct(rate)}
                        </td>
                        <td className="py-2.5 pl-4">{i === 0 && (m.status === 'confirmed' ? <span className="ta-tone-ok">{STATUS_LABEL[m.status]}</span> : STATUS_LABEL[m.status])}</td>
                        <td className="py-2.5 text-right text-caption text-muted-foreground tabular">{s ? `${dateText(s.savedAt)}${s.savedByName ? ` ${s.savedByName}` : ''}` : '저장 전'}</td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Dock>
        <button type="button" className="ta-fab" onClick={() => setAdding(true)}>
          새 메뉴
        </button>
      </Dock>
    </div>
  );
}

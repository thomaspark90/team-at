'use client';

import { useState } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';
import Dock from '@/components/ui/Dock';
import { unitPrice, type IngredientMap } from '@/lib/menu-cost/calc';
import type { Ingredient, IngredientKind, PriceHistory } from '@/lib/menu-cost/types';
import IngredientEditor from './IngredientEditor';
import { API, type Send } from './api';
import { dateText, qtyText, unitPriceText, won } from './format';

// 재료표 — 사는 재료와 만드는 재료. 줄을 펼치면 수정과 단가 변경 이력.

export default function IngredientPanel({ ingredients, byId, send }: { ingredients: Ingredient[]; byId: IngredientMap; send: Send }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState<IngredientKind | null>(null);
  const [history, setHistory] = useState<PriceHistory[] | null>(null);

  const buy = ingredients.filter((i) => i.kind === 'buy');
  const make = ingredients.filter((i) => i.kind === 'make');

  const open = (id: number) => {
    setAdding(null);
    setHistory(null);
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    fetch(`${API}/ingredients?id=${id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setHistory(j?.history ?? []))
      .catch(() => setHistory([]));
  };

  const row = (ing: Ingredient) => {
    const p = unitPrice(ing, byId);
    const isOpen = openId === ing.id;
    return (
      <li key={ing.id} className="py-1">
        <button type="button" className="flex min-h-12 w-full items-center gap-4 text-left" aria-expanded={isOpen} onClick={() => open(ing.id)}>
          <span className="min-w-0 flex-1">
            <span className="text-body">{ing.name}</span>
            <span className="ml-2 text-caption text-muted-foreground">
              {ing.kind === 'buy'
                ? `${won(ing.price)}${ing.vatIncluded ? '' : ' (VAT 별도)'} / ${qtyText(ing.packQty, ing.packUnit)}`
                : `완성 ${qtyText(ing.packQty, ing.packUnit)} · 재료 ${ing.lines.length}가지`}
              {ing.yieldRate < 1 ? ` · 수율 ${Math.round(ing.yieldRate * 100)}%` : ''}
              {ing.gPerMl ? ` · 1ml = ${ing.gPerMl}g` : ''}
            </span>
          </span>
          <span className="shrink-0 text-body tabular">{p.ok ? unitPriceText(p.value, ing.packUnit) : <span className="ta-tone-warn">계산 불가</span>}</span>
          <Chevron open={isOpen} className="text-muted-foreground" />
        </button>
        {isOpen && (
          <div className="pb-4">
            {!p.ok && <p className="ta-error mt-1 text-body">{p.problem}</p>}
            <IngredientEditor
              key={ing.updatedAt}
              kind={ing.kind}
              item={ing}
              buyOptions={buy}
              byId={byId}
              onCancel={() => setOpenId(null)}
              onSave={async (body) => {
                const ok = !!(await send('/ingredients', 'PATCH', { id: ing.id, ...body }));
                if (ok) setOpenId(null);
                return ok;
              }}
              onDelete={async () => {
                if (await send('/ingredients', 'PATCH', { id: ing.id, deleted: true })) setOpenId(null);
              }}
            />
            {ing.kind === 'buy' && history && history.length > 0 && (
              <div className="mt-4">
                <p className="ta-label">이전 단가</p>
                <ul className="mt-1 space-y-1">
                  {history.map((h) => (
                    <li key={h.id} className="text-body text-muted-foreground tabular">
                      {dateText(h.replacedAt)} 까지 · {won(h.price)}
                      {h.vatIncluded ? '' : ' (VAT 별도)'} / {qtyText(h.packQty, h.packUnit)}
                      {h.yieldRate < 1 ? ` · 수율 ${Math.round(h.yieldRate * 100)}%` : ''}
                      {h.replacedByName ? ` · ${h.replacedByName}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </li>
    );
  };

  const section = (kind: IngredientKind, title: string, list: Ingredient[]) => (
    <section className="ta-panel">
      <div className="flex items-center justify-between">
        <h3 className="text-body font-medium">
          {title} {list.length}
        </h3>
        {kind === 'make' && (
          <button
            type="button"
            className="min-h-10 text-body text-muted-foreground hover:text-foreground"
            onClick={() => {
              setOpenId(null);
              setAdding('make');
            }}
          >
            +
          </button>
        )}
      </div>
      {adding === kind && (
        <IngredientEditor
          kind={kind}
          item={null}
          buyOptions={buy}
          byId={byId}
          onCancel={() => setAdding(null)}
          onSave={async (body) => {
            const ok = !!(await send('/ingredients', 'POST', body));
            if (ok) setAdding(null);
            return ok;
          }}
        />
      )}
      {list.length === 0 && adding !== kind ? <p className="mt-2 text-body text-muted-foreground">없음</p> : <ul className="mt-1">{list.map(row)}</ul>}
    </section>
  );

  return (
    <div className="space-y-12">
      {section('buy', '사는 재료', buy)}
      {section('make', '만드는 재료', make)}
      <p className="text-caption text-muted-foreground">단가는 VAT 포함 기준이며 수율을 반영한 값입니다.</p>
      <Dock>
        <button
          type="button"
          className="ta-fab"
          onClick={() => {
            setOpenId(null);
            setAdding('buy');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          재료 추가
        </button>
      </Dock>
    </div>
  );
}

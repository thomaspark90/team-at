'use client';

import { useEffect, useState } from 'react';
import type { IngredientMap } from '@/lib/menu-cost/calc';
import type { Ingredient, IngredientKind } from '@/lib/menu-cost/types';
import LinesEditor from './LinesEditor';
import { API } from './api';
import { PACK_LABEL, fromDraft, fromPackChoice, qtyText, toDraft, toPackChoice, today, type DraftLine, type PackChoice } from './format';

// 재료 입력 — 사는 재료(구매가 · 구매 용량)와 만드는 재료(레시피 · 완성량).
// 구매가는 VAT 포함 여부를 함께 적는다. 계산은 VAT 포함으로 맞춰서 한다.

type ReorderOption = { id: number; name: string; packQty: number | null; packUnit: 'g' | 'ml' | 'ea' | null };

export default function IngredientEditor({
  kind,
  item,
  buyOptions,
  byId,
  onSave,
  onCancel,
  onDelete,
}: {
  kind: IngredientKind;
  item: Ingredient | null; // null = 새 재료
  buyOptions: Ingredient[]; // 만드는 재료의 레시피에 넣을 수 있는 사는 재료
  byId: IngredientMap;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const pack = item ? toPackChoice(item.packQty, item.packUnit) : { qty: '', unit: (kind === 'make' ? 'ml' : 'g') as PackChoice };
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [vatIncluded, setVatIncluded] = useState(item?.vatIncluded ?? true);
  const [qty, setQty] = useState(pack.qty);
  const [unit, setUnit] = useState<PackChoice>(pack.unit);
  const [gPerMl, setGPerMl] = useState(item?.gPerMl != null ? String(item.gPerMl) : '');
  const [yieldPct, setYieldPct] = useState(String(Math.round((item?.yieldRate ?? 1) * 1000) / 10));
  const [priceDate, setPriceDate] = useState(item?.priceDate ?? (item ? '' : today()));
  const [note, setNote] = useState(item?.note ?? '');
  const [lines, setLines] = useState<DraftLine[]>(item ? toDraft(item.lines) : []);
  const [reorderItemId, setReorderItemId] = useState<number | null>(item?.reorderItemId ?? null);
  const [reorder, setReorder] = useState<ReorderOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // 새 사는 재료를 만들 때만 발주 품목을 불러온다 — 이름과 규격을 채워 준다(가격은 사람이 넣는다).
  useEffect(() => {
    if (item || kind !== 'buy') return;
    fetch(`${API}/reorder-items`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setReorder(j?.items ?? []))
      .catch(() => {});
  }, [item, kind]);

  const pickReorder = (id: number) => {
    const r = reorder.find((x) => x.id === id);
    if (!r) return setReorderItemId(null);
    setReorderItemId(r.id);
    setName(r.name);
    if (r.packQty && r.packUnit) {
      const c = toPackChoice(r.packQty, r.packUnit);
      setQty(c.qty);
      setUnit(c.unit);
    }
  };

  const save = async () => {
    const p = fromPackChoice(qty, unit);
    if (!p) return setError(kind === 'make' ? '완성량을 숫자로 적어 주세요.' : '구매 용량을 숫자로 적어 주세요.');
    const y = Number(yieldPct);
    if (!(y > 0 && y <= 100)) return setError('수율은 1~100% 사이로 적어 주세요.');
    const body: Record<string, unknown> = { name, ...p, gPerMl: p.packUnit === 'ea' ? null : gPerMl.trim() || null, yieldRate: y / 100, note };
    if (kind === 'buy') {
      if (!price.trim() || !(Number(price) >= 0)) return setError('구매가를 원 단위 숫자로 적어 주세요. 값이 없는 재료(물 · 얼음)는 0 을 적습니다.');
      Object.assign(body, { price: Number(price), vatIncluded, priceDate, reorderItemId });
    } else {
      const l = fromDraft(lines);
      if (typeof l === 'string') return setError(l);
      if (!l.length) return setError('들어가는 재료를 한 줄 이상 적어 주세요.');
      body.lines = l;
    }
    setError(null);
    setSaving(true);
    await onSave(item ? body : { ...body, kind });
    setSaving(false);
  };

  const p = fromPackChoice(qty, unit);
  return (
    <form
      className="mt-3 grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {!item && kind === 'buy' && reorder.length > 0 && (
        <label className="ta-label sm:col-span-2">
          발주 품목에서 가져오기
          <select className="ta-input mt-1 w-full" value={reorderItemId ?? ''} onChange={(e) => pickReorder(Number(e.target.value))}>
            <option value="">직접 입력</option>
            {reorder.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.packQty && r.packUnit ? ` · ${qtyText(r.packQty, r.packUnit)}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="ta-label sm:col-span-2">
        이름
        <input className="ta-input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </label>
      {kind === 'buy' && (
        <div>
          <p className="ta-label">구매가 (원)</p>
          <div className="mt-1 flex items-center gap-3">
            <input className="ta-input w-32 text-right tabular" aria-label="구매가" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
            <label className="flex min-h-10 items-center gap-2 text-body">
              <input type="checkbox" checked={vatIncluded} onChange={(e) => setVatIncluded(e.target.checked)} />
              VAT 포함
            </label>
          </div>
        </div>
      )}
      <div>
        <p className="ta-label">{kind === 'make' ? '완성량' : '구매 용량 (묶음이면 합계)'}</p>
        <div className="mt-1 flex items-center gap-2">
          <input className="ta-input w-28 text-right tabular" aria-label="용량" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1" />
          <select className="ta-input w-auto" aria-label="용량 단위" value={unit} onChange={(e) => setUnit(e.target.value as PackChoice)}>
            {(Object.keys(PACK_LABEL) as PackChoice[]).map((u) => (
              <option key={u} value={u}>
                {PACK_LABEL[u]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {unit !== 'ea' && (
        <label className="ta-label">
          환산값 — 1ml 가 몇 g (g 과 ml 를 섞어 적을 때만)
          <input className="ta-input mt-1 block w-28 text-right tabular" inputMode="decimal" value={gPerMl} onChange={(e) => setGPerMl(e.target.value)} placeholder="비움" />
        </label>
      )}
      <label className="ta-label">
        수율 (%) — 쓸 수 있는 비율
        <input className="ta-input mt-1 block w-24 text-right tabular" inputMode="decimal" value={yieldPct} onChange={(e) => setYieldPct(e.target.value)} />
      </label>
      {kind === 'buy' && (
        <label className="ta-label">
          구매가 기준일
          <input type="date" className="ta-input mt-1 block w-44" value={priceDate} onChange={(e) => setPriceDate(e.target.value)} />
        </label>
      )}
      {kind === 'make' && (
        <div className="sm:col-span-2">
          <p className="ta-label">들어가는 재료 — 완성량 {p ? qtyText(p.packQty, p.packUnit) : ''} 을 만드는 양</p>
          <div className="mt-1">
            <LinesEditor draft={lines} onChange={setLines} options={buyOptions.filter((o) => o.id !== item?.id)} byId={byId} />
          </div>
        </div>
      )}
      <label className="ta-label sm:col-span-2">
        메모
        <input className="ta-input mt-1 w-full" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </label>
      {error && <p className="ta-error text-body sm:col-span-2">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
        <div className="flex gap-1">
          <button type="submit" className="ta-btn" disabled={saving}>
            저장
          </button>
          <button type="button" className="ta-btn" onClick={onCancel}>
            취소
          </button>
        </div>
        {onDelete && (
          <button type="button" className="min-h-10 text-body text-muted-foreground hover:text-foreground" onClick={onDelete}>
            삭제
          </button>
        )}
      </div>
    </form>
  );
}

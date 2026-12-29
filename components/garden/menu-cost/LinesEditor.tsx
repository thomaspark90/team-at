'use client';

import { costLines, usableUnits, type IngredientMap } from '@/lib/menu-cost/calc';
import { UNIT_LABEL, type Ingredient, type Unit } from '@/lib/menu-cost/types';
import { previewLines, won, type DraftLine } from './format';

// 레시피 줄 편집 — 재료 · 사용량 · 단위. 메뉴 변형 · 만드는 재료 · 포장 세트가 같이 쓴다.
// 단위는 그 재료에 적을 수 있는 것만 고를 수 있다(환산값이 없으면 기준 단위 하나).

export default function LinesEditor({
  draft,
  onChange,
  options,
  byId,
  addLabel = '+ 재료',
}: {
  draft: DraftLine[];
  onChange: (next: DraftLine[]) => void;
  options: Ingredient[]; // 고를 수 있는 재료
  byId: IngredientMap; // 계산용 — 전체 재료
  addLabel?: string;
}) {
  const set = (i: number, patch: Partial<DraftLine>) => onChange(draft.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  const costOf = (d: DraftLine): string => {
    const one = previewLines([d]);
    if (!one.length) return '';
    const r = costLines(one, byId);
    return r.lines.length ? won(r.lines[0].cost) : '계산 불가';
  };

  return (
    <div>
      <ul className="space-y-1">
        {draft.map((d, i) => {
          const ing = d.ingredientId !== null ? byId.get(d.ingredientId) : undefined;
          const units: Unit[] = ing ? usableUnits(ing) : [d.unit];
          return (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <select
                className="ta-input min-w-[10rem] flex-1"
                aria-label="재료"
                value={d.ingredientId ?? ''}
                onChange={(e) => {
                  const next = options.find((o) => o.id === Number(e.target.value));
                  // 재료를 바꾸면 단위를 그 재료의 기준 단위로 맞춘다 — 못 쓰는 단위가 남지 않게.
                  set(i, { ingredientId: next ? next.id : null, unit: next ? next.packUnit : d.unit });
                }}
              >
                <option value="">재료 선택</option>
                {/* 고를 수 없게 된 재료(지워짐 등)가 이미 들어 있으면 그대로 보여 준다 */}
                {ing && !options.some((o) => o.id === ing.id) && <option value={ing.id}>{ing.name}</option>}
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                    {o.kind === 'make' ? ' (만드는 재료)' : ''}
                  </option>
                ))}
              </select>
              <input
                className="ta-input w-24 text-right tabular"
                aria-label="사용량"
                inputMode="decimal"
                value={d.qty}
                onChange={(e) => set(i, { qty: e.target.value })}
                placeholder="0"
              />
              <select className="ta-input w-auto" aria-label="단위" value={d.unit} onChange={(e) => set(i, { unit: e.target.value as Unit })} disabled={units.length < 2}>
                {units.map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABEL[u]}
                  </option>
                ))}
              </select>
              <span className="w-24 text-right text-body tabular text-muted-foreground">{costOf(d)}</span>
              <button type="button" className="min-h-10 px-2 text-body text-muted-foreground hover:text-foreground" aria-label="줄 지우기" onClick={() => onChange(draft.filter((_, j) => j !== i))}>
                ×
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="mt-1 min-h-10 text-body text-muted-foreground hover:text-foreground"
        onClick={() => onChange([...draft, { ingredientId: null, qty: '', unit: 'g' }])}
      >
        {addLabel}
      </button>
    </div>
  );
}

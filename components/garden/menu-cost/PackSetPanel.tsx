'use client';

import { useState } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';
import Dock from '@/components/ui/Dock';
import { costLines, sumCost, type IngredientMap } from '@/lib/menu-cost/calc';
import type { Ingredient, PackSet } from '@/lib/menu-cost/types';
import LinesEditor from './LinesEditor';
import type { Send } from './api';
import { fromDraft, toDraft, won, type DraftLine } from './format';

// 포장 세트 — 포장 한 잔에 붙는 소모품(컵 · 뚜껑 · 빨대) 묶음. 변형에 붙이면 포장 기준 재료비에 더해진다.

function Editor({
  set,
  ingredients,
  byId,
  onSave,
  onCancel,
  onDelete,
}: {
  set: PackSet | null;
  ingredients: Ingredient[];
  byId: IngredientMap;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(set?.name ?? '');
  const [lines, setLines] = useState<DraftLine[]>(set ? toDraft(set.lines) : []);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const l = fromDraft(lines);
        if (typeof l === 'string') return setError(l);
        setError(null);
        await onSave({ name, lines: l });
      }}
    >
      <label className="ta-label block">
        이름
        <input className="ta-input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="ICE 포장" />
      </label>
      <div>
        <p className="ta-label">소모품 — 한 잔에 드는 양</p>
        <div className="mt-1">
          <LinesEditor draft={lines} onChange={setLines} options={ingredients} byId={byId} addLabel="+ 소모품" />
        </div>
      </div>
      {error && <p className="ta-error text-body">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          <button type="submit" className="ta-btn">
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

export default function PackSetPanel({ packSets, ingredients, byId, send }: { packSets: PackSet[]; ingredients: Ingredient[]; byId: IngredientMap; send: Send }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <section className="ta-panel">
      <h3 className="text-body font-medium">포장 세트 {packSets.length}</h3>
      {adding && (
        <Editor
          set={null}
          ingredients={ingredients}
          byId={byId}
          onCancel={() => setAdding(false)}
          onSave={async (body) => {
            const ok = !!(await send('/pack-sets', 'POST', body));
            if (ok) setAdding(false);
            return ok;
          }}
        />
      )}
      {packSets.length === 0 && !adding && <p className="mt-2 text-body text-muted-foreground">없음</p>}
      <ul className="mt-1">
        {packSets.map((s) => {
          const c = costLines(s.lines, byId);
          const isOpen = openId === s.id;
          return (
            <li key={s.id} className="py-1">
              <button
                type="button"
                className="flex min-h-12 w-full items-center gap-4 text-left"
                aria-expanded={isOpen}
                onClick={() => {
                  setAdding(false);
                  setOpenId(isOpen ? null : s.id);
                }}
              >
                <span className="min-w-0 flex-1">
                  <span className="text-body">{s.name}</span>
                  <span className="ml-2 text-caption text-muted-foreground">{c.lines.map((l) => l.name).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-body tabular">{c.problems.length ? <span className="ta-tone-warn">계산 불가</span> : `한 잔 ${won(sumCost(c.lines))}`}</span>
                <Chevron open={isOpen} className="text-muted-foreground" />
              </button>
              {isOpen && (
                <div className="pb-4">
                  {c.problems.map((p) => (
                    <p key={p} className="ta-error mt-1 text-body">
                      {p}
                    </p>
                  ))}
                  <Editor
                    set={s}
                    ingredients={ingredients}
                    byId={byId}
                    onCancel={() => setOpenId(null)}
                    onSave={async (body) => {
                      const ok = !!(await send('/pack-sets', 'PATCH', { id: s.id, ...body }));
                      if (ok) setOpenId(null);
                      return ok;
                    }}
                    onDelete={async () => {
                      if (await send('/pack-sets', 'PATCH', { id: s.id, deleted: true })) setOpenId(null);
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Dock>
        <button
          type="button"
          className="ta-fab"
          onClick={() => {
            setOpenId(null);
            setAdding(true);
          }}
        >
          포장 세트 추가
        </button>
      </Dock>
    </section>
  );
}

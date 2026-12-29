'use client';

import { useState } from 'react';
import type { IngredientMap } from '@/lib/menu-cost/calc';
import { CATEGORY_LABEL, STATUS_LABEL, type Ingredient, type Menu, type MenuCategory, type MenuStatus, type PackSet, type Settings } from '@/lib/menu-cost/types';
import VariantCard from './VariantCard';
import type { Send } from './api';

// 메뉴 하나 — 이름 · 분류 · 완성 수량 · 상태와 변형들.
//   · 확정: 변형마다 가장 최근 저장본에 「확정」 표시가 붙는다(다시 계산하지 않는다).
//   · 복제: 시안을 나란히 보려고 메뉴를 통째로 베낀다. 채택하지 않은 쪽은 보관으로 보낸다.
//   · 삭제: 보관한 메뉴만.

const STATUSES: MenuStatus[] = ['draft', 'confirmed', 'archived'];
const CATEGORIES = Object.keys(CATEGORY_LABEL) as MenuCategory[];

export default function MenuDetail({
  menu,
  ingredients,
  packSets,
  byId,
  settings,
  send,
  onClose,
  onOpen,
}: {
  menu: Menu;
  ingredients: Ingredient[];
  packSets: PackSet[];
  byId: IngredientMap;
  settings: Settings;
  send: Send;
  onClose: () => void;
  onOpen: (id: number) => void;
}) {
  const [name, setName] = useState(menu.name);
  const [category, setCategory] = useState<MenuCategory>(menu.category);
  const [yieldCount, setYieldCount] = useState(String(menu.yieldCount));
  const [note, setNote] = useState(menu.note);
  const [newVariant, setNewVariant] = useState<{ name: string; copyFrom: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const metaDirty = name !== menu.name || category !== menu.category || Number(yieldCount) !== menu.yieldCount || note !== menu.note;
  const patch = (body: Record<string, unknown>) => send('/menus', 'PATCH', { id: menu.id, ...body });

  const saveMeta = async () => {
    if (!(Number(yieldCount) > 0)) return setError('완성 수량을 숫자로 적어 주세요.');
    setError(null);
    await patch({ name, category, yieldCount: Number(yieldCount), note });
  };

  return (
    <div className="space-y-12">
      <section className="ta-surface relative">
        <button type="button" className="absolute right-3 top-2 min-h-10 px-2 text-title text-muted-foreground hover:text-foreground" aria-label="목록으로" onClick={onClose}>
          ×
        </button>
        <div className="grid gap-3 pr-10 sm:grid-cols-[1fr_auto_auto]">
          <label className="ta-label">
            메뉴 이름
            <input className="ta-input mt-1 w-full text-title" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </label>
          <label className="ta-label">
            분류
            <select className="ta-input mt-1 block w-32" value={category} onChange={(e) => setCategory(e.target.value as MenuCategory)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="ta-label">
            완성 수량
            <input className="ta-input mt-1 block w-24 text-right tabular" inputMode="decimal" value={yieldCount} onChange={(e) => setYieldCount(e.target.value)} />
          </label>
          <label className="ta-label sm:col-span-3">
            메모
            <input className="ta-input mt-1 w-full" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          </label>
        </div>
        {error && <p className="ta-error mt-2 text-body">{error}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="ta-seg" role="group" aria-label="상태">
            {STATUSES.map((st) => (
              <button key={st} type="button" aria-pressed={menu.status === st} className={`ta-seg-item ${menu.status === st ? 'ta-seg-on' : ''}`} onClick={() => menu.status !== st && patch({ status: st })}>
                {STATUS_LABEL[st]}
              </button>
            ))}
          </div>
          {metaDirty && (
            <button type="button" className="ta-btn" onClick={saveMeta}>
              저장
            </button>
          )}
          <button
            type="button"
            className="min-h-10 text-body text-muted-foreground hover:text-foreground"
            onClick={async () => {
              const r = await send('/menus', 'POST', { cloneFrom: menu.id });
              if (r) onOpen(Number(r.id));
            }}
          >
            복제
          </button>
          {menu.status === 'archived' && (
            <button
              type="button"
              className="min-h-10 text-body text-muted-foreground hover:text-foreground"
              onClick={async () => {
                if (await patch({ deleted: true })) onClose();
              }}
            >
              삭제
            </button>
          )}
        </div>
        {metaDirty && Number(yieldCount) !== menu.yieldCount && (
          <p className="mt-2 text-caption text-muted-foreground">완성 수량을 바꿔도 저장해 둔 재료비는 그대로입니다. 변형에서 다시 계산해야 반영됩니다.</p>
        )}
      </section>

      {menu.variants.map((v) => (
        <VariantCard
          // 그 변형이 저장될 때만 입력 칸을 새로 채운다 — 다른 변형에 적던 내용은 건드리지 않는다.
          key={`${v.id}:${v.latest?.id ?? 0}:${v.name}`}
          variant={v}
          yieldCount={menu.yieldCount}
          unitWord={menu.category === 'drink' ? '잔' : '개'}
          ingredients={ingredients}
          packSets={packSets}
          byId={byId}
          settings={settings}
          canDelete={menu.variants.length > 1}
          send={send}
        />
      ))}

      <section className="ta-panel">
        {newVariant ? (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send('/variants', 'POST', { menuId: menu.id, name: newVariant.name, copyFrom: newVariant.copyFrom })) setNewVariant(null);
            }}
          >
            <label className="ta-label">
              변형 이름
              <input className="ta-input mt-1 block w-36" value={newVariant.name} onChange={(e) => setNewVariant({ ...newVariant, name: e.target.value })} maxLength={30} placeholder="HOT" autoFocus />
            </label>
            <label className="ta-label">
              레시피 복사
              <select
                className="ta-input mt-1 block w-40"
                value={newVariant.copyFrom ?? ''}
                onChange={(e) => setNewVariant({ ...newVariant, copyFrom: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">빈 레시피</option>
                {menu.variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name || '기본'} 에서
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="ta-btn">
              추가
            </button>
            <button type="button" className="ta-btn" onClick={() => setNewVariant(null)}>
              취소
            </button>
          </form>
        ) : (
          <button type="button" className="min-h-10 text-body text-muted-foreground hover:text-foreground" onClick={() => setNewVariant({ name: '', copyFrom: menu.variants[0]?.id ?? null })}>
            + 변형
          </button>
        )}
      </section>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { indexIngredients } from '@/lib/menu-cost/calc';
import type { Board } from '@/lib/menu-cost/types';
import IngredientPanel from './IngredientPanel';
import MenuDetail from './MenuDetail';
import MenuList from './MenuList';
import PackSetPanel from './PackSetPanel';
import SettingsPanel from './SettingsPanel';
import { API, type Send } from './api';
import { jsonInit } from './format';

// 메뉴 원가 — 출시 전 메뉴의 레시피 · 잔당 재료비 · 원가율(2026-12-22 대표 결정).
// 재료표(단가) → 메뉴 › 변형 › 레시피 → 저장본. 숫자는 저장 당시 값으로 남고, 재료 단가가 바뀌면 표시만 붙는다.

type Tab = 'menus' | 'ingredients' | 'packs' | 'settings';
const TABS: { id: Tab; label: string }[] = [
  { id: 'menus', label: '메뉴' },
  { id: 'ingredients', label: '재료' },
  { id: 'packs', label: '포장 세트' },
  { id: 'settings', label: '설정' },
];

export default function MenuCostManager() {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('menus');
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(API, { cache: 'no-store' }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok || !j || j.error) return setError(j?.error ?? '불러오지 못했습니다.');
    setBoard(j as Board);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** 저장하고 전체를 다시 불러온다 — 단가 하나가 여러 메뉴 숫자를 바꾸므로 통째로 받는다. */
  const send: Send = useCallback(
    async (path, method, body) => {
      const r = await fetch(`${API}${path}`, jsonInit(method, body)).catch(() => null);
      const j = await r?.json().catch(() => null);
      if (!r?.ok) {
        setError(j?.error ?? '저장하지 못했습니다. 연결을 확인해 주세요.');
        return null;
      }
      setError(null);
      await load();
      return (j ?? {}) as Record<string, unknown>;
    },
    [load],
  );

  const byId = useMemo(() => indexIngredients(board?.ingredients ?? []), [board]);
  const openMenu = board?.menus.find((m) => m.id === openMenuId) ?? null;

  return (
    <div className="space-y-8">
      <UnderlineTabs<Tab>
        ariaLabel="메뉴 원가 화면"
        items={TABS}
        value={tab}
        onSelect={(t) => {
          setTab(t);
          setOpenMenuId(null);
          setError(null);
        }}
      />
      {error && <p className="ta-error text-body">{error}</p>}
      {board === null && !error && <p className="text-body text-muted-foreground">불러오는 중</p>}
      {board !== null && tab === 'menus' && !openMenu && (
        <>
          {board.ingredients.length === 0 && <p className="text-body text-muted-foreground">재료 탭에서 재료와 구매가를 먼저 넣어 주세요.</p>}
          <MenuList menus={board.menus} packSets={board.packSets} byId={byId} settings={board.settings} send={send} onOpen={setOpenMenuId} />
        </>
      )}
      {board !== null && tab === 'menus' && openMenu && (
        <MenuDetail
          key={openMenu.id}
          menu={openMenu}
          ingredients={board.ingredients}
          packSets={board.packSets}
          byId={byId}
          settings={board.settings}
          send={send}
          onClose={() => setOpenMenuId(null)}
          onOpen={setOpenMenuId}
        />
      )}
      {board !== null && tab === 'ingredients' && <IngredientPanel ingredients={board.ingredients} byId={byId} send={send} />}
      {board !== null && tab === 'packs' && <PackSetPanel packSets={board.packSets} ingredients={board.ingredients} byId={byId} send={send} />}
      {board !== null && tab === 'settings' && <SettingsPanel settings={board.settings} send={send} />}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { CATEGORY_LABEL, type MenuCategory } from '@/lib/menu-cost/types';

// 새 메뉴 — 이름 · 분류 · 변형. 음료는 ICE · HOT 두 변형으로 시작하고, 그 밖은 변형 하나로 시작한다.

const CATEGORIES = Object.keys(CATEGORY_LABEL) as MenuCategory[];
type Preset = 'icehot' | 'ice' | 'hot' | 'one';
const PRESET_LABEL: Record<Preset, string> = { icehot: 'ICE · HOT', ice: 'ICE 만', hot: 'HOT 만', one: '구분 없음' };
const PRESET_NAMES: Record<Preset, string[]> = { icehot: ['ICE', 'HOT'], ice: ['ICE'], hot: ['HOT'], one: [''] };

export default function NewMenuForm({ onCreate, onCancel }: { onCreate: (body: Record<string, unknown>) => Promise<boolean>; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>('drink');
  const [preset, setPreset] = useState<Preset>('icehot');
  const [yieldCount, setYieldCount] = useState('1');
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="ta-panel grid gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setError('메뉴 이름을 적어 주세요.');
        if (!(Number(yieldCount) > 0)) return setError('완성 수량을 숫자로 적어 주세요.');
        setError(null);
        await onCreate({ name, category, yieldCount: Number(yieldCount), variants: PRESET_NAMES[category === 'drink' ? preset : 'one'] });
      }}
    >
      <label className="ta-label sm:col-span-2">
        메뉴 이름
        <input className="ta-input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
      </label>
      <label className="ta-label">
        분류
        <select className="ta-input mt-1 block w-full" value={category} onChange={(e) => setCategory(e.target.value as MenuCategory)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      {category === 'drink' ? (
        <label className="ta-label">
          변형
          <select className="ta-input mt-1 block w-full" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
            {(Object.keys(PRESET_LABEL) as Preset[]).map((p) => (
              <option key={p} value={p}>
                {PRESET_LABEL[p]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="ta-label">
          완성 수량 — 레시피 한 번에 나오는 개수
          <input className="ta-input mt-1 block w-24 text-right tabular" inputMode="decimal" value={yieldCount} onChange={(e) => setYieldCount(e.target.value)} />
        </label>
      )}
      {error && <p className="ta-error text-body sm:col-span-2">{error}</p>}
      <div className="flex gap-1 sm:col-span-2">
        <button type="submit" className="ta-btn">
          만들기
        </button>
        <button type="button" className="ta-btn" onClick={onCancel}>
          취소
        </button>
      </div>
    </form>
  );
}

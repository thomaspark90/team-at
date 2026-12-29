'use client';

import { useState } from 'react';
import type { Settings } from '@/lib/menu-cost/types';
import type { Send } from './api';

// 목표 원가율 범위 · 포장 할인. 범위를 비워 두면 원가율만 보여주고 권장 판매가 · 범위 표시는 하지 않는다.

const toPct = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 10));

export default function SettingsPanel({ settings, send }: { settings: Settings; send: Send }) {
  const [min, setMin] = useState(toPct(settings.targetMin));
  const [max, setMax] = useState(toPct(settings.targetMax));
  const [discount, setDiscount] = useState(String(settings.takeoutDiscount || 0));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaved(false);
    const blank = !min.trim() && !max.trim();
    if (!blank && !(Number(min) > 0 && Number(max) < 100 && Number(min) < Number(max))) return setError('아래 끝이 위 끝보다 작게, 1~99 사이로 적어 주세요.');
    const d = discount.trim() ? Number(discount) : 0;
    if (!Number.isInteger(d) || d < 0) return setError('포장 할인은 0 이상의 원 단위 숫자로 적어 주세요.');
    setError(null);
    const ok = await send('/settings', 'PATCH', { ...(blank ? { targetMin: null, targetMax: null } : { targetMin: Number(min) / 100, targetMax: Number(max) / 100 }), takeoutDiscount: d });
    if (ok) setSaved(true);
  };

  return (
    <section className="ta-panel">
      <h3 className="text-body font-medium">목표 원가율 · 포장 할인</h3>
      <form
        className="mt-3 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="ta-label">
          아래 끝 (%)
          <input className="ta-input mt-1 block w-24 text-right tabular" inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="비움" />
        </label>
        <span className="pb-2 text-body text-muted-foreground">~</span>
        <label className="ta-label">
          위 끝 (%)
          <input className="ta-input mt-1 block w-24 text-right tabular" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} placeholder="비움" />
        </label>
        <label className="ta-label ml-6">
          포장 할인 (원, VAT 포함)
          <input className="ta-input mt-1 block w-28 text-right tabular" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
        </label>
        <button type="submit" className="ta-btn">
          저장
        </button>
        {saved && <span className="pb-2 text-body ta-tone-ok">저장됨</span>}
      </form>
      {error && <p className="ta-error mt-2 text-body">{error}</p>}
      <p className="mt-3 text-caption text-muted-foreground">
        메뉴에 적는 판매가는 매장(홀) 기준이고, 포장 판매가는 거기서 포장 할인을 뺀 값입니다. 원가율은 매장 재료비 ÷ 매장 판매가, 포장 재료비 ÷ 포장 판매가로 따로 냅니다(모두 VAT 포함).
        목표 범위를 넣으면 권장 판매가가 500원 단위로 나오고, 포장 원가율이 벗어난 메뉴에 표시가 붙습니다. 포장 할인을 바꾸면 그 뒤에 저장하거나 다시 계산한 메뉴부터 반영됩니다.
      </p>
    </section>
  );
}

'use client';

import { useState } from 'react';
import { costRate, costVariant, differs, rateVerdict, suggestedRange, type IngredientMap } from '@/lib/menu-cost/calc';
import type { Ingredient, PackSet, Settings, Variant } from '@/lib/menu-cost/types';
import LinesEditor from './LinesEditor';
import SnapshotHistory from './SnapshotHistory';
import type { Send } from './api';
import { dateText, fromDraft, pct, previewLines, toDraft, won, type DraftLine } from './format';

// 변형 하나(ICE · HOT 등) — 레시피 · 포장 세트 · 예정 판매가.
//   · 큰 숫자는 가장 최근 저장본(저장 당시 값)이다. 재료 단가를 고쳐도 저절로 바뀌지 않는다.
//   · 재료 단가가 그 뒤로 바뀌었으면 「지금 단가로는」 한 줄이 붙고, [다시 계산]을 눌러야 새 저장본이 생긴다.
//   · 원가율은 포장 기준 재료비 ÷ 판매가(둘 다 VAT 포함).

export default function VariantCard({
  variant,
  yieldCount,
  ingredients,
  packSets,
  byId,
  settings,
  canDelete,
  send,
}: {
  variant: Variant;
  yieldCount: number;
  ingredients: Ingredient[];
  packSets: PackSet[];
  byId: IngredientMap;
  settings: Settings;
  canDelete: boolean;
  send: Send;
}) {
  const [name, setName] = useState(variant.name);
  const [lines, setLines] = useState<DraftLine[]>(toDraft(variant.lines));
  const [packSetId, setPackSetId] = useState<number | null>(variant.packSetId);
  const [price, setPrice] = useState(variant.salePrice === null ? '' : String(variant.salePrice));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);

  const saved = variant.latest;
  const dirty =
    name !== variant.name ||
    packSetId !== variant.packSetId ||
    price.trim() !== (variant.salePrice === null ? '' : String(variant.salePrice)) ||
    JSON.stringify(lines) !== JSON.stringify(toDraft(variant.lines));

  const priceNum = price.trim() && Number.isFinite(Number(price)) ? Number(price) : null;
  const packSet = packSets.find((p) => p.id === packSetId) ?? null;
  const now = costVariant({ lines: previewLines(lines), packSet, yieldCount }, byId); // 화면에 적힌 레시피를 지금 단가로
  const range = suggestedRange(now.costTakeout, settings);
  const verdict = rateVerdict(costRate(saved?.costTakeout ?? now.costTakeout, saved ? saved.salePrice : priceNum), settings);
  const stale = !dirty && saved !== null && !now.problems.length && (differs(saved.costTakeout, now.costTakeout) || differs(saved.costStore, now.costStore));

  const run = async (body: Record<string, unknown>) => {
    setBusy(true);
    const ok = !!(await send('/variants', 'PATCH', { id: variant.id, ...body }));
    setBusy(false);
    if (ok) setHistoryKey((k) => k + 1);
    return ok;
  };

  const save = async () => {
    const l = fromDraft(lines);
    if (typeof l === 'string') return setError(l);
    if (price.trim() && !(Number.isInteger(Number(price)) && Number(price) >= 0)) return setError('판매가는 원 단위 숫자로 적어 주세요.');
    setError(null);
    // 이름만 바꿨으면 저장본을 새로 만들지 않는다 — 재료비에 영향이 없다.
    const costDirty =
      packSetId !== variant.packSetId ||
      price.trim() !== (variant.salePrice === null ? '' : String(variant.salePrice)) ||
      JSON.stringify(lines) !== JSON.stringify(toDraft(variant.lines));
    await run(costDirty ? { name, lines: l, packSetId, salePrice: price.trim() ? Number(price) : null } : { name });
  };

  return (
    <section className="ta-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input className="ta-input w-40 text-title" aria-label="변형 이름" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="기본" />
        {canDelete && (
          <button type="button" className="min-h-10 text-body text-muted-foreground hover:text-foreground" onClick={() => run({ deleted: true })}>
            삭제
          </button>
        )}
      </div>

      {saved ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            <div>
              <p className="ta-label">재료비 · 포장 기준</p>
              <p className="text-title tabular">{won(saved.costTakeout)}</p>
            </div>
            <div>
              <p className="ta-label">매장 기준</p>
              <p className="text-title tabular">{won(saved.costStore)}</p>
            </div>
            <div>
              <p className="ta-label">판매가</p>
              <p className="text-title tabular">{saved.salePrice ? won(saved.salePrice) : '미정'}</p>
            </div>
            <div>
              <p className="ta-label">원가율</p>
              <p className="text-title tabular">
                {pct(costRate(saved.costTakeout, saved.salePrice))}
                {verdict === 'over' && <span className="ml-2 text-caption ta-tone-bad">목표보다 높음</span>}
                {verdict === 'under' && <span className="ml-2 text-caption ta-tone-info">목표보다 낮음</span>}
              </p>
            </div>
          </div>
          <p className="mt-1 text-caption text-muted-foreground">
            {dateText(saved.savedAt)} 저장 당시 값{saved.savedByName ? ` · ${saved.savedByName}` : ''}
            {saved.confirmed ? ' · 확정' : ''}
          </p>
          {stale && (
            <p className="mt-2 text-body">
              <span className="ta-tone-warn">단가 변동</span>
              <span className="ml-2 tabular">
                지금 단가로는 포장 {won(now.costTakeout)} · 매장 {won(now.costStore)}
                {saved.salePrice ? ` · 원가율 ${pct(costRate(now.costTakeout, saved.salePrice))}` : ''}
              </span>
              <button type="button" className="ml-3 min-h-10 text-body underline" disabled={busy} onClick={() => run({ recalc: true })}>
                지금 단가로 다시 계산
              </button>
            </p>
          )}
        </div>
      ) : (
        <p className="mt-3 text-body text-muted-foreground">아직 저장한 적이 없습니다.</p>
      )}

      <div className="mt-6">
        <p className="ta-label">레시피{yieldCount !== 1 ? ` — 한 번에 ${yieldCount}개 만드는 양` : ' — 한 잔'}</p>
        <div className="mt-1">
          <LinesEditor draft={lines} onChange={setLines} options={ingredients} byId={byId} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-3">
        <label className="ta-label">
          포장 세트
          <select className="ta-input mt-1 block w-48" value={packSetId ?? ''} onChange={(e) => setPackSetId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">없음</option>
            {packSets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="ta-label">
          예정 판매가 (원, VAT 포함)
          <input className="ta-input mt-1 block w-36 text-right tabular" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="미정" />
        </label>
      </div>

      {dirty && (
        <p className="mt-4 text-body tabular">
          <span className="text-muted-foreground">저장 전 · 지금 단가로 </span>
          포장 {won(now.costTakeout)} · 매장 {won(now.costStore)}
          {priceNum ? ` · 원가율 ${pct(costRate(now.costTakeout, priceNum))}` : ''}
        </p>
      )}
      {range && !priceNum && (
        <p className="mt-1 text-body tabular text-muted-foreground">
          권장 판매가 {won(range.low)} ~ {won(range.high)} (목표 원가율 {Math.round((settings.targetMin ?? 0) * 100)}~{Math.round((settings.targetMax ?? 0) * 100)}%, VAT 포함)
        </p>
      )}
      {now.problems.map((p) => (
        <p key={p} className="ta-error mt-2 text-body">
          {p}
        </p>
      ))}
      {error && <p className="ta-error mt-2 text-body">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-1">
        <button type="button" className="ta-btn" disabled={busy || !dirty || now.problems.length > 0} onClick={save}>
          저장
        </button>
        {dirty && (
          <button
            type="button"
            className="ta-btn"
            onClick={() => {
              setName(variant.name);
              setLines(toDraft(variant.lines));
              setPackSetId(variant.packSetId);
              setPrice(variant.salePrice === null ? '' : String(variant.salePrice));
              setError(null);
            }}
          >
            되돌리기
          </button>
        )}
        <button type="button" className="ml-2 min-h-10 text-body text-muted-foreground hover:text-foreground" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
          이력 {variant.snapshotCount}
        </button>
      </div>
      {showHistory && <SnapshotHistory variantId={variant.id} reloadKey={historyKey} />}
    </section>
  );
}

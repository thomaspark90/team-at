'use client';

import { useState } from 'react';
import { costRate, costVariant, differs, rateVerdict, suggestedRange, takeoutPrice, type IngredientMap } from '@/lib/menu-cost/calc';
import type { Ingredient, PackSet, Settings, Variant } from '@/lib/menu-cost/types';
import CostSheet from './CostSheet';
import LinesEditor from './LinesEditor';
import SnapshotHistory from './SnapshotHistory';
import type { Send } from './api';
import { dateText, fromDraft, pct, previewLines, toDraft, won, type DraftLine } from './format';

// 변형 하나(ICE · HOT 등) — 레시피 · 포장 세트 · 예정 판매가.
//   · 큰 숫자는 가장 최근 저장본(저장 당시 값)이다. 재료 단가를 고쳐도 저절로 바뀌지 않는다.
//   · 재료 단가가 그 뒤로 바뀌었으면 「지금 단가로는」 한 줄이 붙고, [다시 계산]을 눌러야 새 저장본이 생긴다.
//   · 판매가는 매장(홀) 기준으로 적는다. 포장 판매가 = 매장 판매가 − 포장 할인(설정, 모든 메뉴 공통).
//   · 원가율은 둘로 낸다 — 매장: 매장 재료비(포장 용기 값 없음) ÷ 매장 판매가 / 포장: 포장 재료비 ÷ 포장 판매가. 목표 판정은 포장 쪽으로 한다.
//   · 저장본이 있으면 원가 한 장(CostSheet)을 먼저 보여 주고, 레시피 입력 칸은 [레시피 고치기]로 연다(2026-12-22 대표 결정: 시안 C).

export default function VariantCard({
  variant,
  yieldCount,
  unitWord,
  ingredients,
  packSets,
  byId,
  settings,
  canDelete,
  send,
}: {
  variant: Variant;
  yieldCount: number;
  unitWord: string; // 음료는 '잔', 그 밖은 '개'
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
  const [editing, setEditing] = useState(saved === null); // 저장본이 없으면 입력 칸부터
  const dirty =
    name !== variant.name ||
    packSetId !== variant.packSetId ||
    price.trim() !== (variant.salePrice === null ? '' : String(variant.salePrice)) ||
    JSON.stringify(lines) !== JSON.stringify(toDraft(variant.lines));

  const priceNum = price.trim() && Number.isFinite(Number(price)) ? Number(price) : null;
  const packSet = packSets.find((p) => p.id === packSetId) ?? null;
  const now = costVariant({ lines: previewLines(lines), packSet, yieldCount }, byId); // 화면에 적힌 레시피를 지금 단가로
  const range = suggestedRange(now.costTakeout, settings);
  const discount = settings.takeoutDiscount;
  const savedTakeoutPrice = saved ? takeoutPrice(saved.salePrice, saved.takeoutDiscount) : null;
  const verdict = rateVerdict(costRate(saved?.costTakeout ?? now.costTakeout, saved ? savedTakeoutPrice : takeoutPrice(priceNum, discount)), settings);
  const costMoved = saved !== null && (differs(saved.costTakeout, now.costTakeout) || differs(saved.costStore, now.costStore));
  const discountMoved = saved !== null && saved.takeoutDiscount !== discount;
  const stale = !dirty && saved !== null && !now.problems.length && (costMoved || discountMoved);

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
          <table className="text-body tabular">
            <thead>
              <tr className="text-caption text-muted-foreground">
                <th className="pb-1 text-left font-normal" />
                <th className="pb-1 pl-10 text-right font-normal">재료비</th>
                <th className="pb-1 pl-10 text-right font-normal">판매가</th>
                <th className="pb-1 pl-10 text-right font-normal">원가율</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="py-1 text-muted-foreground">매장</td>
                <td className="py-1 pl-10 text-right text-title">{won(saved.costStore)}</td>
                <td className="py-1 pl-10 text-right text-title">{saved.salePrice ? won(saved.salePrice) : '미정'}</td>
                <td className="py-1 pl-10 text-right text-title">{pct(costRate(saved.costStore, saved.salePrice))}</td>
              </tr>
              <tr>
                <td className="py-1 text-muted-foreground">포장</td>
                <td className="py-1 pl-10 text-right text-title">{won(saved.costTakeout)}</td>
                <td className="py-1 pl-10 text-right text-title">{savedTakeoutPrice !== null ? won(savedTakeoutPrice) : '미정'}</td>
                <td className="py-1 pl-10 text-right text-title">{pct(costRate(saved.costTakeout, savedTakeoutPrice))}</td>
                <td className="py-1 pl-3">
                  {verdict === 'over' && <span className="text-caption ta-tone-bad">목표보다 높음</span>}
                  {verdict === 'under' && <span className="text-caption ta-tone-info">목표보다 낮음</span>}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="mt-2 text-caption text-muted-foreground">
            {dateText(saved.savedAt)} 저장 당시 값{saved.savedByName ? ` · ${saved.savedByName}` : ''}
            {saved.confirmed ? ' · 확정' : ''} · 매장 재료비에는 포장 용기 값이 들어가지 않습니다
            {saved.takeoutDiscount > 0 ? ` · 포장 판매가 = 매장 판매가 − ${won(saved.takeoutDiscount)}` : ''}
          </p>
          {stale && (
            <p className="mt-2 text-body">
              <span className="ta-tone-warn">{costMoved ? '단가 변동' : '포장 할인 변동'}</span>
              <span className="ml-2 tabular">
                지금 기준으로는 매장 {won(now.costStore)}
                {saved.salePrice ? ` (${pct(costRate(now.costStore, saved.salePrice))})` : ''} · 포장 {won(now.costTakeout)}
                {saved.salePrice ? ` (${pct(costRate(now.costTakeout, takeoutPrice(saved.salePrice, discount)))})` : ''}
              </span>
              <button type="button" className="ml-3 min-h-10 text-body underline" disabled={busy} onClick={() => run({ recalc: true })}>
                지금 기준으로 다시 계산
              </button>
            </p>
          )}
          <div className="mt-8">
            <CostSheet detail={saved.detail} costTakeout={saved.costTakeout} byId={byId} unitWord={unitWord} />
          </div>
        </div>
      ) : (
        <p className="mt-3 text-body text-muted-foreground">아직 저장한 적이 없습니다.</p>
      )}

      {(editing || dirty) && (
        <>
          <div className="mt-8">
            <p className="ta-label">레시피{yieldCount !== 1 ? ` — 한 번에 ${yieldCount}개 만드는 양` : ` — 한 ${unitWord}`}</p>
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
              예정 판매가 — 매장 (원, VAT 포함)
              <input className="ta-input mt-1 block w-36 text-right tabular" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="미정" />
            </label>
            {priceNum !== null && discount > 0 && (
              <p className="pb-2 text-body tabular text-muted-foreground">
                포장 {won(takeoutPrice(priceNum, discount) ?? 0)} (포장 할인 {won(discount)})
              </p>
            )}
          </div>
        </>
      )}

      {dirty && (
        <p className="mt-4 text-body tabular">
          <span className="text-muted-foreground">저장 전 · 지금 단가로 </span>
          매장 {won(now.costStore)}
          {priceNum ? ` (${pct(costRate(now.costStore, priceNum))})` : ''} · 포장 {won(now.costTakeout)}
          {priceNum ? ` (${pct(costRate(now.costTakeout, takeoutPrice(priceNum, discount)))})` : ''}
        </p>
      )}
      {range && !priceNum && (editing || dirty) && (
        <p className="mt-1 text-body tabular text-muted-foreground">
          권장 매장 판매가 {won(range.low)} ~ {won(range.high)} (목표 원가율 {Math.round((settings.targetMin ?? 0) * 100)}~{Math.round((settings.targetMax ?? 0) * 100)}%, 포장 기준, VAT 포함)
        </p>
      )}
      {now.problems.map((p) => (
        <p key={p} className="ta-error mt-2 text-body">
          {p}
        </p>
      ))}
      {error && <p className="ta-error mt-2 text-body">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-1">
        {editing || dirty ? (
          <button type="button" className="ta-btn" disabled={busy || !dirty || now.problems.length > 0} onClick={save}>
            저장
          </button>
        ) : (
          <button type="button" className="ta-btn" onClick={() => setEditing(true)}>
            레시피 고치기
          </button>
        )}
        {editing && !dirty && saved !== null && (
          <button type="button" className="ta-btn" onClick={() => setEditing(false)}>
            접기
          </button>
        )}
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

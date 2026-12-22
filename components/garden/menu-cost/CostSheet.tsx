import { costLines, sumCost, toBaseQty, type IngredientMap } from '@/lib/menu-cost/calc';
import type { CostedLine, SnapshotDetail } from '@/lib/menu-cost/types';
import { qtyText, unitPriceText, won } from './format';

// 원가 한 장 — 한 잔(한 개) 재료비가 어디서 나오는지(2026-12-22 대표 결정: 시안 C).
//   · 맨 위 막대 하나가 포장 기준 재료비 전체. 조각 아래에 이름 · 금액 · % 를 직접 적는다(색만으로 구분하지 않는다).
//   · 표는 저장본의 줄을 그대로 쓰고, 만드는 재료(청 등)는 그 속을 사는 재료까지 풀어 한 잔 기준으로 보여 준다.
//   · 만드는 재료의 속은 지금 재료표의 비율로 나눈다 — 줄의 합은 늘 저장본 금액과 맞는다.

const INK = ['bg-foreground', 'bg-foreground/60', 'bg-foreground/35', 'bg-foreground/15'];
const MAX_SEGS = 4; // 레시피 조각은 큰 것 셋까지, 나머지는 「그 외」로 묶는다(포장은 따로 한 조각)

interface Child {
  key: string;
  name: string;
  qty: string;
  price: string;
  cost: number;
}

/** 만드는 재료 한 줄의 속 — 그 줄에 쓴 양만큼 줄인 사는 재료들. 사는 재료 줄이면 빈 배열. */
function insideOf(line: CostedLine, byId: IngredientMap, per: number): { caption: string; children: Child[] } | null {
  const ing = byId.get(line.ingredientId);
  if (!ing || ing.kind !== 'make') return null;
  const parts = costLines(ing.lines, byId).lines;
  const batch = sumCost(parts);
  const usable = ing.packQty * ing.yieldRate;
  const base = toBaseQty(line.qty, line.unit, ing);
  if (!(batch > 0) || !(usable > 0) || base === null) return null;
  const scale = (base / usable) * per;
  return {
    caption: `투입 재료 · 한 배치 ${won(batch)} ÷ ${qtyText(usable, ing.packUnit)}`,
    children: parts.map((p) => ({
      key: `${line.ingredientId}-${p.ingredientId}`,
      name: p.name,
      qty: qtyText(Math.round(p.qty * scale * 10) / 10, p.unit),
      price: unitPriceText(p.unitPrice, p.baseUnit),
      cost: (p.cost / batch) * line.cost * per,
    })),
  };
}

export default function CostSheet({
  detail,
  costTakeout,
  byId,
  unitWord,
}: {
  detail: SnapshotDetail;
  costTakeout: number; // 포장 기준 재료비(한 개)
  byId: IngredientMap;
  unitWord: string; // '잔' | '개'
}) {
  const per = 1 / (detail.yieldCount > 0 ? detail.yieldCount : 1); // 레시피는 「한 번 만드는 양」이라 완성 수량으로 나눈다
  const total = costTakeout;
  if (!(total > 0)) return null;
  const share = (cost: number) => `${Math.round((cost / total) * 100)}%`;
  const packCost = sumCost(detail.packLines);

  const recipeSegs = detail.lines.map((l) => ({ name: l.name, cost: l.cost * per })).sort((a, b) => b.cost - a.cost);
  const keep = recipeSegs.length > MAX_SEGS - 1 ? recipeSegs.slice(0, MAX_SEGS - 2) : recipeSegs;
  const rest = recipeSegs.slice(keep.length);
  const segs = [
    ...keep,
    ...(rest.length ? [{ name: `그 외 ${rest.length}개`, cost: rest.reduce((s, r) => s + r.cost, 0) }] : []),
    ...(packCost > 0 ? [{ name: '포장', cost: packCost }] : []),
  ].filter((s) => s.cost > 0);

  return (
    <div>
      <div className="flex gap-[2px]" role="img" aria-label={`${unitWord}당 재료비 구성: ${segs.map((s) => `${s.name} ${won(s.cost)}`).join(', ')}`}>
        {segs.map((s, i) => (
          <div key={s.name} className="min-w-0" style={{ width: `${(s.cost / total) * 100}%` }} title={`${s.name} · ${won(s.cost)} · ${share(s.cost)}`}>
            <div className={`h-3 ${INK[i % INK.length]} ${i === 0 ? 'rounded-l-[4px]' : ''} ${i === segs.length - 1 ? 'rounded-r-[4px]' : ''}`} />
            <p className="mt-2 truncate text-body">{s.name}</p>
            <p className="truncate text-body tabular text-muted-foreground">
              {won(s.cost)} · {share(s.cost)}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[560px] text-body tabular">
          <thead>
            <tr className="border-b border-foreground text-caption text-muted-foreground">
              <th className="py-2 text-left font-normal">재료</th>
              <th className="py-2 text-right font-normal">{unitWord}당 투입양</th>
              <th className="py-2 text-right font-normal">단가</th>
              <th className="py-2 text-right font-normal">{unitWord}당 비용</th>
              <th className="w-16 py-2 text-right font-normal">%</th>
            </tr>
          </thead>
          <tbody>
            {detail.lines.map((l, i) => {
              const inside = insideOf(l, byId, per);
              return [
                <tr key={`l${i}`} className="border-t border-border">
                  <td className="py-3">
                    {l.name}
                    {inside && <span className="ml-3 text-caption text-muted-foreground">{inside.caption}</span>}
                  </td>
                  <td className="py-3 text-right">{qtyText(Math.round(l.qty * per * 10) / 10, l.unit)}</td>
                  <td className="py-3 text-right text-muted-foreground">{unitPriceText(l.unitPrice, l.baseUnit)}</td>
                  <td className="py-3 text-right">{won(l.cost * per)}</td>
                  <td className="py-3 text-right text-muted-foreground">{share(l.cost * per)}</td>
                </tr>,
                ...(inside?.children ?? []).map((c) => (
                  <tr key={c.key} className="text-muted-foreground">
                    <td className="py-1.5 pl-6">
                      <span className="mr-2">└</span>
                      {c.name}
                    </td>
                    <td className="py-1.5 text-right">{c.qty}</td>
                    <td className="py-1.5 text-right">{c.price}</td>
                    <td className="py-1.5 text-right">{won(c.cost)}</td>
                    <td className="py-1.5 text-right">{share(c.cost)}</td>
                  </tr>
                )),
                inside ? <tr key={`g${i}`} aria-hidden className="h-2" /> : null,
              ];
            })}
            {detail.packLines.length > 0 && (
              <>
                <tr className="border-t border-foreground/40">
                  <td className="py-3">매장 기준 소계</td>
                  <td />
                  <td />
                  <td className="py-3 text-right">{won(total - packCost)}</td>
                  <td className="py-3 text-right text-muted-foreground">{share(total - packCost)}</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="py-3">
                    포장{detail.packSetName && <span className="ml-3 text-caption text-muted-foreground">{detail.packSetName}</span>}
                  </td>
                  <td />
                  <td />
                  <td className="py-3 text-right">{won(packCost)}</td>
                  <td className="py-3 text-right text-muted-foreground">{share(packCost)}</td>
                </tr>
                {detail.packLines.map((p, i) => (
                  <tr key={`p${i}`} className="text-muted-foreground">
                    <td className="py-1.5 pl-6">
                      <span className="mr-2">└</span>
                      {p.name}
                    </td>
                    <td className="py-1.5 text-right">{qtyText(p.qty, p.unit)}</td>
                    <td className="py-1.5 text-right">{unitPriceText(p.unitPrice, p.baseUnit)}</td>
                    <td className="py-1.5 text-right">{won(p.cost)}</td>
                    <td className="py-1.5 text-right">{share(p.cost)}</td>
                  </tr>
                ))}
                <tr aria-hidden className="h-2" />
              </>
            )}
            <tr className="border-t border-foreground">
              <td className="py-3">{detail.packLines.length > 0 ? '포장 기준 합계' : '합계'}</td>
              <td />
              <td />
              <td className="py-3 text-right">{won(total)}</td>
              <td className="py-3 text-right text-muted-foreground">100%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

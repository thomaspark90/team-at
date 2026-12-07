'use client';

import { useState } from 'react';
import { LegendItem, MetricToggle, fmt, type Metric } from './chart-kit';

// 상품 순위 — 가로 막대(2026-12-07 대표 결정: 막대 유지). 지표(판매량/매출)를 바꾸면 그 지표로 다시 줄 세운다. 막대 색 = 상품군(고정 순서 색).
export type RankItem = { key: string; label: string; groupLabel: string; color: string; qty: number; supply: number; takeoutQty: number };

const FIRST = 15;

export default function RankBars({ items, legend }: { items: RankItem[]; legend: { label: string; color: string }[] }) {
  const [metric, setMetric] = useState<Metric>('qty');
  const [all, setAll] = useState(false);
  const sorted = [...items].sort((a, b) => b[metric] - a[metric]);
  const total = sorted.reduce((s, it) => s + it[metric], 0);
  const max = Math.max(1, ...sorted.map((it) => it[metric]));
  const shown = all ? sorted : sorted.slice(0, FIRST);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">상품 순위 ({metric === 'qty' ? '판매량' : '매출'})</h3>
        <MetricToggle value={metric} onChange={setMetric} />
      </div>
      {legend.length > 1 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {legend.map((l) => (
            <LegendItem key={l.label} color={l.color} label={l.label} />
          ))}
        </div>
      )}
      {/* 2026-12-07: 폰(390px)에서 이름 칸이 막대 자리를 다 먹어 막대가 몇 px뿐이던 것 → 이름·값 한 줄 + 아래 전체 폭 막대 */}
      <div className="flex flex-col gap-3">
        {shown.map((it, i) => {
          const v = it[metric];
          return (
            <div
              key={it.key}
              className="flex flex-col gap-1"
              title={`${it.label} · ${it.groupLabel} · 판매량 ${fmt('qty', it.qty)} · 매출 ${fmt('supply', it.supply)} · 포장 ${it.qty > 0 ? ((it.takeoutQty / it.qty) * 100).toFixed(1) : 0}%`}
            >
              <div className="flex items-baseline gap-3">
                <span className="tabular w-6 shrink-0 text-right text-caption text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-body">{it.label}</span>
                <span className="tabular shrink-0 whitespace-nowrap text-caption">
                  {fmt(metric, v)} <span className="text-muted-foreground">· {total > 0 ? ((v / total) * 100).toFixed(1) : '0.0'}%</span>
                </span>
              </div>
              <div className="ml-9 h-1.5 rounded-full bg-muted">
                <div className="h-full rounded-full" style={{ width: `${Math.max(0.5, (v / max) * 100)}%`, background: it.color }} />
              </div>
            </div>
          );
        })}
      </div>
      {sorted.length > FIRST && (
        <button type="button" className="fc-txt self-start text-body" onClick={() => setAll((v) => !v)}>
          {all ? '상위 15개만 보기' : `전체 ${sorted.length}개 보기`}
        </button>
      )}
    </div>
  );
}

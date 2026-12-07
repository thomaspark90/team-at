'use client';

import { useState } from 'react';
import { LegendItem, MetricToggle, fmt, type Metric } from './chart-kit';

// 상품 순위 — 가로 막대. 지표(판매량/매출)를 바꾸면 그 지표로 다시 줄 세운다. 막대 색 = 상품군(고정 순서 색).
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
      <div className="flex flex-col gap-2">
        {shown.map((it, i) => {
          const v = it[metric];
          return (
            <div key={it.key} className="grid items-center gap-3" style={{ gridTemplateColumns: '24px minmax(120px, 200px) 1fr' }}>
              <span className="tabular text-right text-caption text-muted-foreground">{i + 1}</span>
              <span className="truncate text-body" title={`${it.label} · ${it.groupLabel}`}>
                {it.label}
              </span>
              <div className="flex min-w-0 items-center gap-2">
                <div
                  title={`${it.label} · 판매량 ${fmt('qty', it.qty)} · 매출 ${fmt('supply', it.supply)} · 포장 ${it.qty > 0 ? ((it.takeoutQty / it.qty) * 100).toFixed(1) : 0}%`}
                  style={{ width: `${Math.max(0.5, (v / max) * 70)}%`, height: 16, background: it.color, borderRadius: '0 4px 4px 0' }}
                />
                <span className="tabular whitespace-nowrap text-caption">
                  {fmt(metric, v)} <span className="text-muted-foreground">· {total > 0 ? ((v / total) * 100).toFixed(1) : '0.0'}%</span>
                </span>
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

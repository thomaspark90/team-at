'use client';

import { useState } from 'react';
import PointLines from './PointLines';
import { MetricToggle, fmt, type Metric } from './chart-kit';

// 추이 — 주별·월별 상품군(대분류) 선(쌓지 않음, 2026-12-07 대표 지시). 모든 점에 값, 끝점 오른쪽 이름 직접 라벨.
// 색은 항목 고정 순서로 미리 정해져 들어온다(순위 아님).
export type Series = { key: string; label: string; color: string; qty: number[]; supply: number[] };

export default function TrendLines({ labels, partial, series, title }: { labels: string[]; partial?: boolean[]; series: Series[]; title: string }) {
  const [metric, setMetric] = useState<Metric>('qty');
  const lines = series.map((s) => {
    const values = metric === 'qty' ? s.qty : s.supply;
    return { key: s.key, label: s.label, color: s.color, values, tips: values.map((v) => fmt(metric, v)) };
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">{title}</h3>
        <MetricToggle value={metric} onChange={setMetric} />
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: {metric === 'qty' ? '개' : '만 원 (VAT 별도)'} · 점선은 고른 기간에 일부만 걸친 칸
      </p>
      <PointLines xLabels={labels} series={lines} kind={metric === 'qty' ? 'count' : 'won'} partial={partial} startLabels endLabels height={300} ariaLabel={title} />
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, GRID, LegendItem, MetricToggle, SURFACE, TipBox, axisTick, axisUnit, fmt, tickFmt, type Metric } from './chart-kit';

// 추이 — 주별·월별 누적 막대(상품군별 색). 색은 항목 고정 순서로 미리 정해져 들어온다(순위 아님).
export type Series = { key: string; label: string; color: string; qty: number[]; supply: number[] };

export default function TrendStack({ labels, series, title }: { labels: string[]; series: Series[]; title: string }) {
  const [metric, setMetric] = useState<Metric>('qty');
  const data = labels.map((label, i) => {
    const row: Record<string, string | number> = { label };
    for (const s of series) row[s.key] = (metric === 'qty' ? s.qty : s.supply)[i];
    return row;
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">{title}</h3>
        <MetricToggle value={metric} onChange={setMetric} />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {series.map((s) => (
          <LegendItem key={s.key} color={s.color} label={s.label} />
        ))}
      </div>
      <div style={{ width: '100%', height: 280 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 4 }} barCategoryGap="24%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={8} />
            <YAxis
              tickFormatter={tickFmt(metric)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={56}
              label={{ value: axisUnit(metric), position: 'insideTopLeft', dy: -14, fill: AXIS, fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const total = payload.reduce((s, p) => s + (Number(p.value) || 0), 0);
                return (
                  <TipBox
                    title={`${label} · 합계 ${fmt(metric, total)}`}
                    lines={[...payload].reverse().map((p) => {
                      const s = series.find((x) => x.key === p.dataKey)!;
                      return { color: s.color, label: s.label, value: fmt(metric, Number(p.value) || 0) };
                    })}
                  />
                );
              }}
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="a"
                fill={s.color}
                stroke={SURFACE}
                strokeWidth={1}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

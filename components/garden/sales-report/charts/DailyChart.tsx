'use client';

import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DailyPoint } from '@/lib/garden/sales-report';
import { AXIS, GRID, MetricToggle, SLOTS, TipBox, axisTick, axisUnit, fmt, tickFmt, type Metric } from './chart-kit';

// 요약 — 고른 기간의 하루하루 판매량/매출 막대. 0인 날(휴무)은 막대 없음.
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;
const dowOf = (ymd: string) => DOW[new Date(ymd + 'T00:00:00Z').getUTCDay()];

export default function DailyChart({ data }: { data: DailyPoint[] }) {
  const [metric, setMetric] = useState<Metric>('supply');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">하루별 {metric === 'qty' ? '판매량' : '매출'}</h3>
        <MetricToggle value={metric} onChange={setMetric} />
      </div>
      <div style={{ width: '100%', height: 240 }}>
        <ResponsiveContainer>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barCategoryGap={data.length > 40 ? 1 : '20%'}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="date" tickFormatter={dayLabel} tick={axisTick} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
            <YAxis
              tickFormatter={tickFmt(metric)}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={56}
              label={{ value: axisUnit(metric), angle: 0, position: 'insideTopLeft', dy: -8, fill: AXIS, fontSize: 11 }}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
              content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload ? (payload[0].payload as DailyPoint) : null;
                if (!p) return null;
                return (
                  <TipBox
                    title={`${dayLabel(p.date)} (${dowOf(p.date)})`}
                    lines={[
                      { label: '판매량', value: fmt('qty', p.qty) },
                      { label: '매출', value: fmt('supply', p.supply) },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey={metric} fill={SLOTS[0]} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, GRID, MAX_SERIES, MetricToggle, SLOTS, TipBox, axisTick, axisUnit, fmt, tickFmt, type Metric } from './chart-kit';

// 비교 — 상품군·상품을 체크(토글)해서 같은 그래프에 선으로 겹쳐 본다(2026-12-07 대표 지시).
// 색은 체크한 순서대로 빈 슬롯을 받아 체크가 유지되는 동안 그대로(다른 걸 끄고 켜도 남은 선 색이 안 바뀐다).
// 최대 6개 — 그 이상은 색 구분이 안 돼 막는다.
export type CompareItem = { key: string; label: string; isGroup: boolean; qty: number[]; supply: number[]; total: { qty: number; supply: number } };

export default function CompareLines({ labels, items, initial }: { labels: string[]; items: CompareItem[]; initial: string[] }) {
  const [metric, setMetric] = useState<Metric>('qty');
  // key → 슬롯 번호
  const [picked, setPicked] = useState<Record<string, number>>(() =>
    Object.fromEntries(initial.slice(0, MAX_SERIES).map((k, i) => [k, i])),
  );
  const count = Object.keys(picked).length;

  const toggle = (key: string) =>
    setPicked((cur) => {
      if (key in cur) {
        const { [key]: _drop, ...rest } = cur;
        return rest;
      }
      if (Object.keys(cur).length >= MAX_SERIES) return cur;
      const used = new Set(Object.values(cur));
      const slot = SLOTS.findIndex((_, i) => !used.has(i));
      return { ...cur, [key]: slot };
    });

  const shown = items.filter((it) => it.key in picked);
  const data = labels.map((label, i) => {
    const row: Record<string, string | number> = { label };
    for (const it of shown) row[it.key] = (metric === 'qty' ? it.qty : it.supply)[i];
    return row;
  });
  const colorOf = (key: string) => SLOTS[picked[key]];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">
          항목 비교 <span className="text-caption font-normal text-muted-foreground">— 체크한 항목을 겹쳐 봐요 (최대 {MAX_SERIES}개, {count}개 선택)</span>
        </h3>
        <div className="flex items-center gap-5">
          {count > 0 && (
            <button type="button" className="fc-txt text-body" onClick={() => setPicked({})}>
              모두 해제
            </button>
          )}
          <MetricToggle value={metric} onChange={setMetric} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="비교할 항목">
        {items.map((it) => {
          const on = it.key in picked;
          const full = !on && count >= MAX_SERIES;
          return (
            <button
              key={it.key}
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={full}
              onClick={() => toggle(it.key)}
              title={full ? `최대 ${MAX_SERIES}개까지 비교할 수 있어요` : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-caption transition-colors ${
                on ? 'border-foreground text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
              } ${it.isGroup ? 'font-medium' : ''} ${full ? 'cursor-not-allowed opacity-40' : ''}`}
            >
              <span
                aria-hidden
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  display: 'inline-block',
                  background: on ? colorOf(it.key) : 'transparent',
                  border: on ? 'none' : '1px solid hsl(var(--border))',
                }}
              />
              {it.label}
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <p className="m-0 py-10 text-center text-body text-muted-foreground">위에서 비교할 항목을 골라 주세요.</p>
      ) : (
        <>
        <p className="m-0 text-caption text-muted-foreground">단위: {axisUnit(metric)} · 첫·끝 칸은 고른 기간에 걸친 일부일 수 있어요</p>
        <div style={{ width: '100%', height: 300 }}>
          <ResponsiveContainer>
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={8} />
              <YAxis
                tickFormatter={tickFmt(metric)}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={56}
              />
              <Tooltip
                cursor={{ stroke: AXIS, strokeDasharray: '3 3' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const lines = [...payload]
                    .sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0))
                    .map((p) => {
                      const it = shown.find((x) => x.key === p.dataKey)!;
                      return { color: colorOf(it.key), label: it.label, value: fmt(metric, Number(p.value) || 0) };
                    });
                  return <TipBox title={String(label)} lines={lines} />;
                }}
              />
              {shown.map((it) => (
                <Line
                  key={it.key}
                  dataKey={it.key}
                  name={it.label}
                  stroke={colorOf(it.key)}
                  strokeWidth={2}
                  dot={labels.length <= 16 ? { r: 3, strokeWidth: 0, fill: colorOf(it.key) } : false}
                  activeDot={{ r: 5, stroke: 'var(--chart-surface)', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        </>
      )}
    </div>
  );
}

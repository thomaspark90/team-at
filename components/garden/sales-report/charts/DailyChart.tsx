'use client';

import { useState } from 'react';
import type { DailyPoint } from '@/lib/garden/sales-report';
import PointLines from './PointLines';
import { MetricToggle, SLOTS, fmt, type Metric } from './chart-kit';

// 요약 — 고른 기간의 하루하루 판매량/매출 선(2026-12-07 대표 결정). 점이 많아 숫자는 주요 점만:
// 처음·끝·최고·최저 + 주마다 첫 영업일(기간이 길면 달마다). 나머지는 누르거나 마우스를 올리면 보인다.
// 7일 이하면 전부 표기. 0인 날(휴무)도 선이 0으로 내려간다.
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dayLabel = (ymd: string) => `${Number(ymd.slice(5, 7))}.${Number(ymd.slice(8, 10))}`;
const dowOf = (ymd: string) => new Date(ymd + 'T00:00:00Z').getUTCDay();

export default function DailyChart({ data }: { data: DailyPoint[] }) {
  const [metric, setMetric] = useState<Metric>('supply');
  const long = data.length > 120;
  const values = data.map((p) => p[metric]);
  // 주(월~일)마다 첫 영업일 — 양재천은 월요일 휴무가 많아 '월요일'로 잡으면 0이 찍힌다. 기간이 길면 달마다.
  const seen = new Set<string>();
  const extra = data.flatMap((p, i) => {
    if (!values[i]) return [];
    const d = new Date(p.date + 'T00:00:00Z');
    const key = long ? p.date.slice(0, 7) : new Date(d.getTime() - ((dowOf(p.date) + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
    if (seen.has(key)) return [];
    seen.add(key);
    return [i];
  });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">하루별 {metric === 'qty' ? '판매량' : '매출'}</h3>
        <MetricToggle value={metric} onChange={setMetric} />
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: {metric === 'qty' ? '개' : '만 원 (VAT 별도)'} · 숫자는 처음·끝·최고·최저·{long ? '달마다' : '주마다'} 첫 영업일만, 나머지는 누르면 보여요
      </p>
      <PointLines
        xLabels={data.map((p) => dayLabel(p.date))}
        tipTitles={data.map((p) => `${dayLabel(p.date)} (${DOW[dowOf(p.date)]})`)}
        series={[
          {
            key: metric,
            label: metric === 'qty' ? '판매량' : '매출',
            color: SLOTS[0],
            values,
            tips: data.map((p) => (p.qty === 0 && p.supply === 0 ? '기록 없음(휴무)' : `${fmt('qty', p.qty)} · ${fmt('supply', p.supply)}`)),
          },
        ]}
        kind={metric === 'qty' ? 'count' : 'won'}
        labelMode={data.length <= 7 ? 'all' : 'key'}
        extraKeys={extra}
        height={240}
        ariaLabel={`하루별 ${metric === 'qty' ? '판매량' : '매출'}`}
      />
    </div>
  );
}

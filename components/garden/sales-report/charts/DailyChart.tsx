'use client';

import { useState } from 'react';
import { mondayOf } from '@/lib/garden/review-sales';
import { partialBuckets, type DailyPoint } from '@/lib/garden/sales-report';
import { periodLabels, periodNote, periodTitles } from '@/lib/garden/period-labels';
import PointLines from './PointLines';
import { MetricToggle, SLOTS, fmt, type Metric } from './chart-kit';

// 요약 — 고른 기간의 판매량/매출 선(2026-12-07 대표 결정). [일별 | 주별 | 월별] 토글(같은 날 추가 지시) —
// 라벨은 월 Jan·Feb…, 주 W1(Jan)…(lib/garden/period-labels.ts). 첫·끝이 일부 기간인 칸은 점선.
// 일별: 숫자는 주요 점만(처음·끝·최고·최저 + 주마다 첫 영업일, 기간이 길면 달마다). 휴무일(기록 없는 날)은 점 없이 건너뛴다.
type Gran = 'day' | 'week' | 'month';
const GRAN_LABEL: Record<Gran, string> = { day: '일별', week: '주별', month: '월별' };
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dowOf = (ymd: string) => new Date(ymd + 'T00:00:00Z').getUTCDay();

export default function DailyChart({ data }: { data: DailyPoint[] }) {
  const [metric, setMetric] = useState<Metric>('supply');
  const [gran, setGran] = useState<Gran>('day');
  if (data.length === 0) return null;
  const range = { from: data[0].date, to: data[data.length - 1].date };

  // 칸 만들기 — 일별은 그대로, 주·월은 합친다
  const keyOf = (d: string) => (gran === 'day' ? d : gran === 'week' ? mondayOf(d) : d.slice(0, 7));
  const buckets: { key: string; qty: number; supply: number }[] = [];
  for (const p of data) {
    const k = keyOf(p.date);
    const last = buckets[buckets.length - 1];
    if (last?.key === k) {
      last.qty += p.qty;
      last.supply += p.supply;
    } else buckets.push({ key: k, qty: p.qty, supply: p.supply });
  }
  const keys = buckets.map((b) => b.key);
  const values = buckets.map((b) => b[metric]);
  const closed = buckets.map((b) => gran === 'day' && b.qty === 0 && b.supply === 0);
  const partial = gran === 'day' ? undefined : partialBuckets(keys, range, gran);
  const labels = periodLabels(keys, gran);
  const titles = gran === 'day' ? keys.map((d, i) => `${labels[i]} (${DOW[dowOf(d)]})`) : periodTitles(keys, gran);

  // 일별 숫자: 주(월~일)마다 첫 영업일 — 기간이 길면 달마다
  const long = data.length > 120;
  const seen = new Set<string>();
  const extra =
    gran !== 'day'
      ? undefined
      : keys.flatMap((d, i) => {
          if (!values[i]) return [];
          const k = long ? d.slice(0, 7) : mondayOf(d);
          if (seen.has(k)) return [];
          seen.add(k);
          return [i];
        });
  const name = metric === 'qty' ? '판매량' : '매출';
  const note = periodNote(gran);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">
          {GRAN_LABEL[gran]} {name}
        </h3>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="ta-seg" role="radiogroup" aria-label="단위">
            {(Object.keys(GRAN_LABEL) as Gran[]).map((g) => (
              <button key={g} type="button" role="radio" aria-checked={gran === g} onClick={() => setGran(g)} className={`ta-seg-item ${gran === g ? 'ta-seg-on' : ''}`}>
                {GRAN_LABEL[g]}
              </button>
            ))}
          </div>
          <MetricToggle value={metric} onChange={setMetric} />
        </div>
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: {metric === 'qty' ? '개' : '만 원 (VAT 별도)'} ·{' '}
        {gran === 'day'
          ? `숫자는 처음·끝·최고·최저·${long ? '달마다' : '주마다'} 첫 영업일만(나머지는 누르면 보여요) · 휴무일은 건너뜀`
          : '점선은 고른 기간에 일부만 걸친 칸'}
      </p>
      <PointLines
        xLabels={labels}
        tipTitles={titles}
        series={[
          {
            key: metric,
            label: name,
            color: SLOTS[0],
            values,
            tips: buckets.map((b, i) => (closed[i] ? '기록 없음(휴무)' : `${fmt('qty', b.qty)} · ${fmt('supply', b.supply)}`)),
          },
        ]}
        kind={metric === 'qty' ? 'count' : 'won'}
        labelMode={gran === 'day' && keys.length > 7 ? 'key' : 'all'}
        extraKeys={extra}
        partial={partial}
        gaps={closed}
        height={240}
        ariaLabel={`${GRAN_LABEL[gran]} ${name}`}
      />
      {note && <p className="m-0 text-caption text-muted-foreground">{note}</p>}
    </div>
  );
}

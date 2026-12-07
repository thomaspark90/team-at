'use client';

import { useState } from 'react';
import PointLines, { type LineSeries } from './PointLines';
import ItemChips, { usePicked } from './ItemChips';
import { MAX_SERIES, MetricToggle, fmt, type Metric } from './chart-kit';
import type { HourItems } from '@/lib/garden/sales-hours';

// 언제 팔리나 — 시간대별 하루 평균(2026-12-07 대표 결정 시안 1-B + 같은 날 추가 지시 "주말·주중 비교, 메뉴들도 비교").
// [평일 | 주말 | 둘 다] — 하나만이면 항목 최대 6개 선, 둘 다면 같은 항목은 같은 색으로 평일 실선·주말 점선, 항목 최대 3개(선 6개).
// 항목 칩은 추이 그래프와 같은 ItemChips(전체·대분류·상품군·상품). 데이터는 시간대 행이 있는 양재천만.
type Mode = 'weekday' | 'weekend' | 'both';
const MODE_LABEL: Record<Mode, string> = { weekday: '평일', weekend: '주말', both: '둘 다' };
const DAY_LABEL = { weekday: '평일', weekend: '주말' } as const;

export default function HourLines({ data, note }: { data: HourItems; note?: string }) {
  const [mode, setMode] = useState<Mode>('both');
  const [metric, setMetric] = useState<Metric>('supply');
  const max = mode === 'both' ? MAX_SERIES / 2 : MAX_SERIES;
  const { picked, count, toggle, limit, clear, colorOf } = usePicked(data.initial, MAX_SERIES);
  const changeMode = (m: Mode) => {
    if (m === 'both' && count > MAX_SERIES / 2) limit(MAX_SERIES / 2);
    setMode(m);
  };
  const shown = data.items.filter((it) => it.key in picked);
  const kinds = mode === 'both' ? (['weekday', 'weekend'] as const) : ([mode] as const);
  const hasDays = (k: 'weekday' | 'weekend') => (k === 'weekday' ? data.weekdayDays : data.weekendDays) > 0;
  const series: LineSeries[] = shown.flatMap((it) =>
    kinds.filter(hasDays).map((k) => {
      const values = it[k][metric];
      return {
        key: `${it.key}:${k}`,
        label: mode === 'both' ? `${it.label} · ${DAY_LABEL[k]}` : it.label,
        color: colorOf(it.key),
        dash: mode === 'both' && k === 'weekend',
        values,
        tips: values.map((v) => fmt(metric, v)),
      };
    }),
  );
  const peakOf = (vals: number[]) => vals.reduce((b, v, i) => (v > vals[b] ? i : b), 0);
  const show = (v: number) => (metric === 'qty' ? `${Math.round(v).toLocaleString('ko-KR')}개` : `${Math.round(v / 10_000).toLocaleString('ko-KR')}만 원`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-center gap-4 text-body" role="radiogroup" aria-label="요일 묶음">
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => changeMode(m)} className={`fc-txt ${mode === m ? 'on' : ''}`}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-5">
          {count > 0 && (
            <button type="button" className="fc-txt text-body" onClick={clear}>
              모두 해제
            </button>
          )}
          <MetricToggle value={metric} onChange={setMetric} />
        </div>
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: {metric === 'qty' ? '개' : '만 원'} (하루 평균{metric === 'supply' ? ', VAT 별도' : ''}) · 평일 {data.weekdayDays}일 · 주말 {data.weekendDays}일
        평균(휴무일 제외){mode === 'both' ? ' · 실선 평일, 점선 주말' : ''}
        {series.length > 2 ? ' · 선이 여럿이면 숫자는 처음·끝·최고·최저만' : ''}
        {note ? ` · ${note}` : ''}
      </p>
      {series.length === 0 ? (
        <p className="m-0 py-10 text-center text-body text-muted-foreground">아래에서 볼 항목을 골라 주세요.</p>
      ) : (
        <PointLines
          xLabels={data.hours.map((h) => `${h}시`)}
          tipTitles={data.hours.map((h) => `${h}시~${h + 1}시 하루 평균`)}
          series={series}
          kind={metric === 'qty' ? 'count' : 'won'}
          endLabels
          labelMode={series.length > 2 ? 'key' : 'all'}
          height={series.length > 2 ? 320 : 280}
          ariaLabel="시간대별 하루 평균"
        />
      )}
      {shown.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-caption text-muted-foreground">
          {shown.map((it) => (
            <li key={it.key}>
              가장 바쁜 시간 · {it.label} —{' '}
              {kinds
                .filter(hasDays)
                .map((k) => {
                  const i = peakOf(it[k][metric]);
                  return `${DAY_LABEL[k]} ${data.hours[i]}시(${show(it[k][metric][i])})`;
                })
                .join(', ')}
            </li>
          ))}
        </ul>
      )}
      <ItemChips items={data.items} picked={picked} max={max} onToggle={toggle} colorOf={colorOf} />
    </div>
  );
}

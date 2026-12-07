'use client';

import PointLines from './PointLines';
import ItemChips, { usePicked, type PickItem } from './ItemChips';
import { MAX_SERIES, MetricToggle, fmt, type Metric } from './chart-kit';
import { useState } from 'react';

// 추이 — 일·주·월 선 하나 + 체크 칩으로 선 더하고 빼기(2026-12-07 대표 결정: 추이·비교 합치기, 시안 3-A).
// 같은 날 추가 지시: 개별 상품도 바로 체크(ItemChips). 처음엔 대분류(전체) 또는 상품군(대분류 선택)이 켜져 있다.
// 최대 6개 — 그 이상은 색 구분이 안 돼 막는다.
export type CompareItem = PickItem & { qty: number[]; supply: number[] };

export default function CompareLines({
  title,
  labels,
  tipTitles,
  note,
  partial,
  gaps,
  items,
  initial,
}: {
  title: string;
  labels: string[];
  tipTitles?: string[];
  note?: string;
  partial?: boolean[];
  /** 건너뛸 칸(일별에서 휴무일) */
  gaps?: boolean[];
  items: CompareItem[];
  initial: string[];
}) {
  const [metric, setMetric] = useState<Metric>('qty');
  const { picked, count, toggle, clear, colorOf } = usePicked(initial);
  const shown = items.filter((it) => it.key in picked);
  // 칸이 많은데 선도 여럿이면(일별) 숫자가 빽빽해져 주요 점만
  const dense = labels.length > 14 && shown.length > 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">{title}</h3>
        <div className="flex items-center gap-5">
          {count > 0 && (
            <button type="button" className="fc-txt text-body" onClick={clear}>
              모두 해제
            </button>
          )}
          <MetricToggle value={metric} onChange={setMetric} />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="m-0 py-10 text-center text-body text-muted-foreground">아래에서 볼 항목을 골라 주세요.</p>
      ) : (
        <>
          <p className="m-0 text-caption text-muted-foreground">
            단위: {metric === 'qty' ? '개' : '만 원 (VAT 별도)'} ·{' '}
            {dense ? '숫자는 처음·끝·최고·최저만(나머지는 누르면 보여요)' : '점선은 고른 기간에 일부만 걸친 칸'}
            {gaps?.some(Boolean) ? ' · 휴무일은 건너뜀' : ''}
          </p>
          <PointLines
            xLabels={labels}
            tipTitles={tipTitles}
            series={shown.map((it) => {
              const values = metric === 'qty' ? it.qty : it.supply;
              return { key: it.key, label: it.label, color: colorOf(it.key), values, tips: values.map((v, i) => (gaps?.[i] ? '휴무' : fmt(metric, v))) };
            })}
            kind={metric === 'qty' ? 'count' : 'won'}
            partial={partial}
            gaps={gaps}
            labelMode={dense ? 'key' : 'all'}
            startLabels
            endLabels
            height={320}
            ariaLabel={title}
          />
          {note && <p className="m-0 text-caption text-muted-foreground">{note}</p>}
        </>
      )}

      <ItemChips items={items} picked={picked} max={MAX_SERIES} onToggle={toggle} colorOf={colorOf} />
    </div>
  );
}

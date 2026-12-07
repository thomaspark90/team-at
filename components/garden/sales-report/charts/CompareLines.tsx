'use client';

import { useState } from 'react';
import PointLines from './PointLines';
import { MAX_SERIES, MetricToggle, SLOTS, fmt, type Metric } from './chart-kit';

// 비교 — 상품군·상품을 체크(토글)해서 같은 그래프에 선으로 겹쳐 본다(2026-12-07 대표 지시).
// 색은 체크한 순서대로 빈 슬롯을 받아 체크가 유지되는 동안 그대로(다른 걸 끄고 켜도 남은 선 색이 안 바뀐다).
// 최대 6개 — 그 이상은 색 구분이 안 돼 막는다.
export type CompareItem = { key: string; label: string; isGroup: boolean; qty: number[]; supply: number[]; total: { qty: number; supply: number } };

export default function CompareLines({
  labels,
  partial,
  items,
  initial,
}: {
  labels: string[];
  partial?: boolean[];
  items: CompareItem[];
  initial: string[];
}) {
  const [metric, setMetric] = useState<Metric>('qty');
  // key → 슬롯 번호
  const [picked, setPicked] = useState<Record<string, number>>(() =>
    Object.fromEntries(initial.slice(0, MAX_SERIES).map((k, i) => [k, i])),
  );
  const count = Object.keys(picked).length;
  // 폰에서 상품 칩 수십 개가 화면을 덮던 것(2026-12-07) → 상품군 칩만 보이고 상품은 펼쳐야 보인다(체크된 상품은 늘 보임).
  const [openProducts, setOpenProducts] = useState(false);
  const productCount = items.filter((it) => !it.isGroup).length;
  const hasGroups = items.some((it) => it.isGroup);
  const visible = items.filter((it) => !hasGroups || it.isGroup || openProducts || it.key in picked);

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
        {visible.map((it) => {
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
        {hasGroups && productCount > 0 && (
          <button type="button" className="fc-txt px-1 py-1 text-caption" aria-expanded={openProducts} onClick={() => setOpenProducts((v) => !v)}>
            {openProducts ? '접기' : `${productCount}개 더 보기`}
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="m-0 py-10 text-center text-body text-muted-foreground">위에서 비교할 항목을 골라 주세요.</p>
      ) : (
        <>
          <p className="m-0 text-caption text-muted-foreground">
            단위: {metric === 'qty' ? '개' : '만 원 (VAT 별도)'} · 점선은 고른 기간에 일부만 걸친 칸
          </p>
          <PointLines
            xLabels={labels}
            series={shown.map((it) => {
              const values = metric === 'qty' ? it.qty : it.supply;
              return { key: it.key, label: it.label, color: colorOf(it.key), values, tips: values.map((v) => fmt(metric, v)) };
            })}
            kind={metric === 'qty' ? 'count' : 'won'}
            partial={partial}
            startLabels
            endLabels
            height={320}
            ariaLabel="항목 비교"
          />
        </>
      )}
    </div>
  );
}

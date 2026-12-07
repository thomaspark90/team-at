'use client';

import { Fragment, useEffect, useState } from 'react';
import PointLines from './PointLines';
import { MAX_SERIES, MetricToggle, SLOTS, fmt, type Metric } from './chart-kit';

// 추이 — 주별·월별 선 하나 + 체크 칩으로 선 더하고 빼기(2026-12-07 대표 결정: 추이·비교 합치기, 시안 3-A).
// 같은 날 추가 지시: 개별 상품도 바로 체크 — 상품 칩을 상품군별로 묶어 보이고, 폰에서는 상품군마다 접힌다.
// 처음엔 대분류(전체) 또는 상품군(대분류 선택)이 켜져 있어 예전 '추이' 그래프와 같다.
// 색은 체크한 순서대로 빈 슬롯을 받아 체크가 유지되는 동안 그대로(다른 걸 끄고 켜도 남은 선 색이 안 바뀐다).
// 최대 6개 — 그 이상은 색 구분이 안 돼 막는다.
export type CompareItem = {
  key: string;
  label: string;
  /** top = 대분류(전체 보기에서만), group = 상품군, product = 상품 */
  level: 'top' | 'group' | 'product';
  /** 상품의 상품군 키 */
  parent?: string;
  qty: number[];
  supply: number[];
};

export default function CompareLines({
  title,
  labels,
  partial,
  items,
  initial,
}: {
  title: string;
  labels: string[];
  partial?: boolean[];
  items: CompareItem[];
  initial: string[];
}) {
  const [metric, setMetric] = useState<Metric>('qty');
  // key → 슬롯 번호
  const [picked, setPicked] = useState<Record<string, number>>(() => Object.fromEntries(initial.slice(0, MAX_SERIES).map((k, i) => [k, i])));
  const count = Object.keys(picked).length;

  const tops = items.filter((it) => it.level === 'top');
  const groups = items.filter((it) => it.level === 'group');
  const productsOf = (g: string) => items.filter((it) => it.level === 'product' && it.parent === g);
  // 상품군 펼침 — 넓은 화면은 모두 펼치고, 폰은 접어 둔다(상품 칩 수십 개가 화면을 덮던 것)
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) setOpen(new Set(groups.map((g) => g.key)));
  }, []);
  const flip = (g: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });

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

  const chip = (it: CompareItem, strong = false) => {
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
        title={full ? `최대 ${MAX_SERIES}개까지 볼 수 있어요` : undefined}
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 py-1 text-caption transition-colors ${
          on ? 'border-foreground text-foreground' : 'border-border text-muted-foreground hover:text-foreground'
        } ${strong ? 'font-medium' : ''} ${full ? 'cursor-not-allowed opacity-40' : ''}`}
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
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">{title}</h3>
        <div className="flex items-center gap-5">
          {count > 0 && (
            <button type="button" className="fc-txt text-body" onClick={() => setPicked({})}>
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
            ariaLabel={title}
          />
        </>
      )}

      <p className="m-0 text-caption text-muted-foreground">
        칩을 눌러 선을 더하고 빼요 — 최대 {MAX_SERIES}개 ({count}개 선택)
      </p>
      {tops.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="대분류">
          {tops.map((it) => chip(it, true))}
        </div>
      )}
      {/* 상품군 칩은 줄줄이 감싸고, 펼친 상품군의 상품 칩은 그 바로 아래 한 줄을 통째로 쓴다(폰에서 세로 길이 줄이기) */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="상품군·상품">
        {groups.map((g) => {
          const ps = productsOf(g.key);
          // 상품이 상품군과 같은 이름 하나뿐이면(브런치바) 상품 칩은 군더더기
          const solo = ps.length === 1 && ps[0].label === g.label;
          const isOpen = open.has(g.key);
          const visible = solo ? [] : isOpen ? ps : ps.filter((p) => p.key in picked);
          return (
            <Fragment key={g.key}>
              <span className="inline-flex items-center">
                {chip(g)}
                {!solo && ps.length > 0 && (
                  <button
                    type="button"
                    className="fc-txt min-h-[32px] min-w-[32px] px-1.5 text-caption tabular"
                    aria-expanded={isOpen}
                    aria-label={`${g.label} 상품 ${ps.length}개 ${isOpen ? '접기' : '펼치기'}`}
                    onClick={() => flip(g.key)}
                  >
                    {ps.length}
                    {isOpen ? ' ▴' : ' ▾'}
                  </button>
                )}
              </span>
              {visible.length > 0 && (
                <div className="flex basis-full flex-wrap gap-2 border-l-2 border-border py-1 pl-3">
                  {visible.map((p) => chip(p))}
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
      <p className="m-0 text-caption text-muted-foreground">상품군 옆 숫자를 누르면 그 상품군의 상품이 펼쳐져요.</p>
    </div>
  );
}

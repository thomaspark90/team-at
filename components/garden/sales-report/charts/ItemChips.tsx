'use client';

import { Fragment, useEffect, useState } from 'react';
import { MAX_SERIES, SLOTS } from './chart-kit';
import Chevron from '@/components/garden/checklist/Chevron';

// 체크 칩 — 추이 그래프·시간대 그래프 공용(2026-12-07 대표 지시: 상품별로 토글 체크해서 보기).
// top(전체·대분류) 칩 한 줄 → 상품군 칩(옆 숫자를 누르면 그 상품군의 상품 칩이 바로 아래 한 줄로 펼쳐짐).
// 넓은 화면은 처음부터 펼치고, 폰은 접어 둔다(체크된 상품은 늘 보임).
// 색은 체크한 순서대로 빈 슬롯을 받아 체크가 유지되는 동안 그대로(다른 걸 끄고 켜도 남은 선 색이 안 바뀐다).
export type PickItem = {
  key: string;
  label: string;
  /** top = 전체·대분류, group = 상품군, product = 상품 */
  level: 'top' | 'group' | 'product';
  /** 상품의 상품군 키 */
  parent?: string;
};

/** key → 슬롯 번호. max 를 넘으면 더 못 켠다. limit(n): 슬롯 번호 순으로 n 개만 남긴다(한도가 줄었을 때). */
export function usePicked(initial: string[], max: number = MAX_SERIES) {
  const [picked, setPicked] = useState<Record<string, number>>(() => Object.fromEntries(initial.slice(0, max).map((k, i) => [k, i])));
  const count = Object.keys(picked).length;
  const toggle = (key: string) =>
    setPicked((cur) => {
      if (key in cur) {
        const { [key]: _drop, ...rest } = cur;
        return rest;
      }
      if (Object.keys(cur).length >= max) return cur;
      const used = new Set(Object.values(cur));
      return { ...cur, [key]: SLOTS.findIndex((_, i) => !used.has(i)) };
    });
  const limit = (n: number) =>
    setPicked((cur) => Object.fromEntries(Object.entries(cur).sort((a, b) => a[1] - b[1]).slice(0, n)));
  return { picked, count, toggle, limit, clear: () => setPicked({}), colorOf: (key: string) => SLOTS[picked[key]] };
}

export default function ItemChips({
  items,
  picked,
  max,
  onToggle,
  colorOf,
}: {
  items: PickItem[];
  picked: Record<string, number>;
  max: number;
  onToggle: (key: string) => void;
  colorOf: (key: string) => string;
}) {
  const count = Object.keys(picked).length;
  const tops = items.filter((it) => it.level === 'top');
  const groups = items.filter((it) => it.level === 'group');
  const productsOf = (g: string) => items.filter((it) => it.level === 'product' && it.parent === g);
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (window.matchMedia('(min-width: 768px)').matches) setOpen(new Set(items.filter((it) => it.level === 'group').map((g) => g.key)));
  }, [items]);
  const flip = (g: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });

  const chip = (it: PickItem, strong = false) => {
    const on = it.key in picked;
    const full = !on && count >= max;
    return (
      <button
        key={it.key}
        type="button"
        role="checkbox"
        aria-checked={on}
        disabled={full}
        onClick={() => onToggle(it.key)}
        title={full ? `최대 ${max}개까지 볼 수 있어요` : undefined}
        className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 py-1 text-caption ring-1 ring-inset transition-colors ${
          on ? 'ring-foreground text-foreground' : 'ring-foreground/15 text-muted-foreground hover:text-foreground'
        } ${strong ? 'font-medium' : ''} ${full ? 'cursor-not-allowed opacity-40' : ''}`}
      >
        <span
          aria-hidden
          style={{
            width: 10,
            height: 10,
            borderRadius: 999,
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
    <div className="flex flex-col gap-3">
      <p className="m-0 text-caption text-muted-foreground">
        칩을 눌러 선을 더하고 빼요 — 최대 {max}개 ({count}개 선택) · 상품군 옆 숫자를 누르면 상품이 펼쳐져요
      </p>
      {tops.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="전체·대분류">
          {tops.map((it) => chip(it, true))}
        </div>
      )}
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
                    <Chevron open={isOpen} className="ml-1 align-middle" />
                  </button>
                )}
              </span>
              {visible.length > 0 && <div className="flex basis-full flex-wrap gap-2 border-l-2 border-border py-1 pl-3">{visible.map((p) => chip(p))}</div>}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

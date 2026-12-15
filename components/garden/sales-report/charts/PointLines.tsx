'use client';

import { useEffect, useRef, useState } from 'react';
import { TipBox } from './chart-kit';
import { clip, dodge, labelPriority, pickLabels, shortCount, shortWon, textWidth } from './line-layout';

// 세일즈 공용 선 그래프(2026-12-07 대표 지시 — 레퍼런스 A·B):
//  - 축·가로 격자 없음. 시점마다 얇은 세로 기준선 + 위에 시점 이름(작게·회색).
//  - 선 2px + 속 빈 점. 점마다 값을 작게(자리가 없으면 처음·끝·최고·최저 우선으로 솎음).
//  - endLabels: 끝점 오른쪽에 '값 이름' 직접 라벨(범례 대신), 겹치면 세로로 밀어냄.
//  - startLabels: 시작점 왼쪽에 시작 값(슬로프용). band: 처음~끝 사이 옅은 띠(슬로프용).
// 마우스를 올리거나 손가락으로 누르면 그 시점의 전체 값을 상자로 보여준다.

export type LineSeries = {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** 툴팁에 쓸 값 문자열(점마다) — 없으면 점 라벨 형식 */
  tips?: string[];
  href?: string;
  /** 선 전체를 점선으로(같은 항목의 두 번째 묶음 — 예: 주말) */
  dash?: boolean;
};
export type ValueKind = 'count' | 'won' | 'pct';

const FMT: Record<ValueKind, (v: number) => string> = {
  count: shortCount,
  won: shortWon,
  pct: (v) => `${v.toFixed(1)}%`,
};

const FS = 12; // 점 라벨 글자 크기(2026-12-12 디자인 시스템 v2: 램프 최소 12)
const FG = 'hsl(var(--foreground))';
const MUTED = 'hsl(var(--muted-foreground))';
const GUIDE = 'var(--chart-grid-stroke)';
const BG = 'hsl(var(--background))';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

export default function PointLines({
  xLabels,
  series,
  kind,
  labelMode = 'all',
  extraKeys,
  startLabels = false,
  endLabels = false,
  band = false,
  height = 260,
  tipTitles,
  partial,
  floor = 0,
  gaps,
  ariaLabel,
}: {
  xLabels: string[];
  series: LineSeries[];
  kind: ValueKind;
  labelMode?: 'all' | 'key';
  extraKeys?: number[];
  startLabels?: boolean;
  endLabels?: boolean;
  band?: boolean;
  height?: number;
  tipTitles?: string[];
  /** 일부 기간만 담긴 칸(첫·끝 주/월) — 그 칸으로 이어지는 선은 점선 */
  partial?: boolean[];
  /** 세로 시작값(기본 0) — 좁은 범위에서 움직이는 값(예: 접시당 그램)만 올린다. 화면에 시작값을 적어 둘 것 */
  floor?: number;
  /** 건너뛸 칸(휴무일 등) — 점·숫자 없이 앞뒤 칸을 바로 잇는다(0으로 떨어져 톱니처럼 보이던 것, 2026-12-07) */
  gaps?: boolean[];
  ariaLabel: string;
}) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const fmt = FMT[kind];
  const n = xLabels.length;

  if (n === 0 || series.length === 0) return null;

  // ---------- 가로 배치 ----------
  const H = height;
  const yTop = 40; // 위: 시점 이름(22) + 최고점 라벨 자리
  const yBot = H - 12;
  const startW = startLabels ? Math.max(...series.map((s) => textWidth(fmt(s.values[0] ?? 0), FS))) + 10 : 0;
  const endTexts = series.map((s) => ({ v: fmt(s.values[n - 1] ?? 0), name: s.label }));
  const maxEndPx = Math.max(90, Math.round(W * 0.36));
  const endW = endLabels ? Math.min(maxEndPx, Math.max(...endTexts.map((t) => textWidth(`${t.v} ${t.name}`, FS))) + 12) : 0;
  const padL = startLabels ? startW + 8 : 16;
  const padR = endLabels ? endW + 8 : 16;
  const plotW = Math.max(10, W - padL - padR);
  const xs = xLabels.map((_, i) => (n === 1 ? padL + plotW / 2 : padL + (i * plotW) / (n - 1)));
  const step = n > 1 ? plotW / (n - 1) : plotW;

  // ---------- 세로 ----------
  const maxV = Math.max(floor + 1, ...series.flatMap((s) => s.values));
  const yOf = (v: number) => yBot - (Math.max(0, v - floor) / (maxV - floor)) * (yBot - yTop);

  // 시점 이름 — 자리 나는 것만
  const xlW = xLabels.map((l) => textWidth(l, FS) + 6);
  const xlAnchor = (i: number) => (n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle');
  const xlCenter = xs.map((x, i) => (xlAnchor(i) === 'start' ? x + xlW[i] / 2 : xlAnchor(i) === 'end' ? x - xlW[i] / 2 : x));
  const xlPicked = pickLabels(xlCenter, xlW, [0, n - 1, ...xLabels.map((_, i) => i)], 8);
  const showAllGuides = step >= 10;

  // 점 라벨 — 시리즈마다 우선순위대로 솎기
  const picked = series.map((s) => {
    const pr = labelPriority(s.values, { all: labelMode === 'all', extra: extraKeys }).filter(
      (i) => !(endLabels && i === n - 1) && !(startLabels && i === 0) && !(labelMode === 'key' && !s.values[i]) && !gaps?.[i],
    );
    const widths = s.values.map((v) => textWidth(fmt(v), FS));
    return pickLabels(xs, widths, pr, 6, s.values.map((v) => yOf(v)), 14);
  });
  // 같은 x 에 놓인 라벨끼리 세로 밀어내기
  const labelY: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    // 숫자 위치: 골짜기 점(한 줄일 때) · 바로 위에 다른 점이 붙어 있는 점은 아래, 나머지는 위 — 선·점에 덜 걸리게.
    const valley = (v: number[]) => n > 1 && (i === 0 || v[i] < v[i - 1]) && (i === n - 1 || v[i] < v[i + 1]);
    const pys = series.map((s) => yOf(s.values[i] ?? 0));
    const near = (k: number, dir: 1 | -1) => pys.some((py, j) => j !== k && (py - pys[k]) * dir > 0 && Math.abs(py - pys[k]) < 18);
    const at = series
      .map((s, k) => ({ k, py: pys[k], below: series.length === 1 ? valley(s.values) : near(k, -1) && !near(k, 1) }))
      .filter(({ k }) => picked[k].has(i));
    const up = at.filter((a) => !a.below);
    const ys = dodge(up.map((a) => a.py - 8), 12, yTop - 6, yBot + 4);
    up.forEach((a, j) => (labelY[`${a.k}:${i}`] = ys[j]));
    at.filter((a) => a.below).forEach((a) => (labelY[`${a.k}:${i}`] = Math.min(a.py + 17, H - 1)));
  }
  // 끝 라벨 세로 밀어내기
  const endY = endLabels ? dodge(series.map((s) => yOf(s.values[n - 1] ?? 0)), 14, yTop - 4, yBot) : [];
  const startY = startLabels ? dodge(series.map((s) => yOf(s.values[0] ?? 0)), 14, yTop - 4, yBot) : [];

  const nearest = (px: number) => {
    let best = 0;
    xs.forEach((x, i) => {
      if (Math.abs(x - px) < Math.abs(xs[best] - px)) best = i;
    });
    return best;
  };

  const tipLeft = hover == null ? 0 : Math.min(Math.max(xs[hover] - 90, 0), Math.max(0, W - 200));

  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible' }}>
          {band && n > 1 && <rect x={xs[0]} y={22} width={xs[n - 1] - xs[0]} height={yBot - 22 + 4} fill="hsl(var(--muted) / 0.55)" />}

          {/* 세로 기준선 + 시점 이름 */}
          {xs.map((x, i) =>
            showAllGuides || xlPicked.has(i) ? <line key={`g${i}`} x1={x} x2={x} y1={24} y2={yBot + 4} stroke={GUIDE} strokeWidth={1} /> : null,
          )}
          {xs.map((x, i) =>
            xlPicked.has(i) ? (
              <text
                key={`x${i}`}
                x={xlAnchor(i) === 'start' ? x - 2 : xlAnchor(i) === 'end' ? x + 2 : x}
                y={14}
                fontSize={FS}
                fill={MUTED}
                letterSpacing="0.04em"
                textAnchor={xlAnchor(i)}
              >
                {xLabels[i]}
              </text>
            ) : null,
          )}

          {hover != null && <line x1={xs[hover]} x2={xs[hover]} y1={24} y2={yBot + 4} stroke={MUTED} strokeWidth={1} strokeDasharray="3 3" />}

          {/* 선 */}
          {series.map((s) => {
            // 일부 기간 칸과 이어지는 구간만 점선. 나머지는 한 줄 실선.
            // 건너뛸 칸(gaps)은 빼고 앞뒤 칸을 바로 잇는다.
            const solid: string[][] = [[]];
            const dashed: string[] = [];
            let prev = -1;
            s.values.forEach((v, i) => {
              if (gaps?.[i]) return;
              const pt = `${xs[i]},${yOf(v)}`;
              if (prev >= 0 && (partial?.[i] || partial?.[prev])) {
                dashed.push(`M${xs[prev]},${yOf(s.values[prev])}L${pt}`);
                solid.push([pt]);
              } else solid[solid.length - 1].push(pt);
              prev = i;
            });
            return (
              <g key={`l${s.key}`} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dash ? '5 4' : undefined}>
                {solid.filter((p) => p.length > 1).map((p, j) => (
                  <polyline key={j} points={p.join(' ')} />
                ))}
                {dashed.length > 0 && <path d={dashed.join('')} strokeDasharray="4 4" />}
              </g>
            );
          })}

          {/* 점 */}
          {series.map((s, k) =>
            s.values.map((v, i) => {
              const show = step >= 9 || picked[k].has(i) || i === 0 || i === n - 1 || hover === i;
              if (!show || gaps?.[i]) return null;
              return <circle key={`d${s.key}${i}`} cx={xs[i]} cy={yOf(v)} r={hover === i ? 4.5 : 3.5} fill={BG} stroke={s.color} strokeWidth={1.75} />;
            }),
          )}

          {/* 점 라벨 */}
          {series.map((s, k) =>
            s.values.map((v, i) => {
              if (!picked[k].has(i)) return null;
              const anchor = !startLabels && n > 1 && i === 0 ? 'start' : !endLabels && n > 1 && i === n - 1 ? 'end' : 'middle';
              const dx = anchor === 'start' ? -3 : anchor === 'end' ? 3 : 0;
              return (
                <text key={`t${s.key}${i}`} x={xs[i] + dx} y={labelY[`${k}:${i}`]} fontSize={FS} fill={MUTED} textAnchor={anchor} className="tabular">
                  {fmt(v)}
                </text>
              );
            }),
          )}

          {/* 시작 값(슬로프) */}
          {startLabels &&
            series.map((s, k) => (
              <text key={`s${s.key}`} x={xs[0] - 9} y={startY[k] + 4} fontSize={FS} fill={FG} textAnchor="end" className="tabular">
                {fmt(s.values[0] ?? 0)}
              </text>
            ))}

          {/* 끝 라벨: 값 + 이름 */}
          {endLabels &&
            series.map((s, k) => {
              const t = endTexts[k];
              const nameMax = endW - textWidth(t.v + ' ', FS) - 4;
              const body = (
                <text x={xs[n - 1] + 9} y={endY[k] + 4} fontSize={FS} textAnchor="start">
                  <tspan fill={FG} fontWeight={500} className="tabular">
                    {t.v}
                  </tspan>
                  <tspan fill={MUTED}> {clip(t.name, Math.max(20, nameMax), FS)}</tspan>
                  <title>{`${s.label} ${t.v}`}</title>
                </text>
              );
              return s.href ? (
                <a key={`e${s.key}`} href={s.href}>
                  {body}
                </a>
              ) : (
                <g key={`e${s.key}`}>{body}</g>
              );
            })}

          {/* 마우스·터치 영역(라벨 링크는 위에 있으니 플롯 영역만) */}
          <rect
            x={Math.max(0, padL - step / 2)}
            y={22}
            width={Math.min(W, plotW + step)}
            height={yBot - 22 + 6}
            fill="transparent"
            // offsetX 는 SVG 자식 요소에서 브라우저마다(특히 iOS 사파리) 기준이 달라 화면 좌표로 계산
            onPointerMove={(e) => setHover(nearest(e.clientX - (e.currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0)))}
            onPointerDown={(e) => setHover(nearest(e.clientX - (e.currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0)))}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
          />
        </svg>
      )}
      {hover != null && (
        <div className="pointer-events-none absolute z-10" style={{ left: tipLeft, top: H - 4 }}>
          <TipBox
            title={tipTitles?.[hover] ?? xLabels[hover]}
            lines={[...series]
              .sort((a, b) => (b.values[hover] ?? 0) - (a.values[hover] ?? 0))
              .map((s) => ({ color: s.color, label: s.label, value: s.tips?.[hover] ?? fmt(s.values[hover] ?? 0) }))}
          />
        </div>
      )}
    </div>
  );
}

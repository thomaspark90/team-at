'use client';

import PointLines from './PointLines';

// 비중 — 직전 같은 길이 기간 → 이번 기간 슬로프(2026-12-07 대표 결정, 레퍼런스 B).
// 판매량·매출 두 패널. 항목별 색 선, 왼쪽 시작 비중, 오른쪽 '비중 이름' 직접 라벨. 툴팁엔 실제 개수·금액.
export type ShareLine = { key: string; label: string; href?: string; color: string; qty: number; supply: number; prevQty: number; prevSupply: number };

const n0 = (n: number) => Math.round(n).toLocaleString('ko-KR');

function Panel({ title, unit, lines, now, prev, periods }: {
  title: string;
  unit: string;
  lines: ShareLine[];
  now: (l: ShareLine) => number;
  prev: (l: ShareLine) => number;
  periods: [string, string];
}) {
  const tNow = lines.reduce((s, l) => s + now(l), 0);
  const tPrev = lines.reduce((s, l) => s + prev(l), 0);
  const share = (v: number, t: number) => (t > 0 ? (v / t) * 100 : 0);
  // 직전 기간에 기록이 없으면(예: '전체' 기간) 0%에서 출발하는 가짜 기울기가 생기므로 이번 기간 점만
  const hasPrev = tPrev > 0;
  const series = lines.map((l) => {
    const p = { v: share(prev(l), tPrev), tip: `${share(prev(l), tPrev).toFixed(1)}% · ${n0(prev(l))}${unit}` };
    const c = { v: share(now(l), tNow), tip: `${share(now(l), tNow).toFixed(1)}% · ${n0(now(l))}${unit}` };
    return {
      key: l.key,
      label: l.label,
      color: l.color,
      href: l.href,
      values: hasPrev ? [p.v, c.v] : [c.v],
      tips: hasPrev ? [p.tip, c.tip] : [c.tip],
    };
  });
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <h3 className="m-0 text-body font-medium">{title} 비중</h3>
      <PointLines
        xLabels={hasPrev ? periods : [periods[1]]}
        series={series}
        kind="pct"
        startLabels={hasPrev}
        endLabels
        band={hasPrev}
        height={230}
        ariaLabel={`${title} 비중 직전 기간 대비`}
      />
      {!hasPrev && <p className="m-0 text-caption text-muted-foreground">직전 같은 길이 기간에 기록이 없어 이번 기간만 보여요.</p>}
    </div>
  );
}

export default function ShareSlope({ lines, periods }: { lines: ShareLine[]; periods: [string, string] }) {
  if (lines.length === 0) return null;
  return (
    <div className="flex flex-col gap-10 md:flex-row md:gap-12">
      <Panel title="판매량" unit="개" lines={lines} now={(l) => l.qty} prev={(l) => l.prevQty} periods={periods} />
      <Panel title="매출" unit="원" lines={lines} now={(l) => l.supply} prev={(l) => l.prevSupply} periods={periods} />
    </div>
  );
}

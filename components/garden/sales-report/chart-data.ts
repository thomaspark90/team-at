// 세일즈 그래프에 넘길 직렬화 가능한 데이터 — 서버에서 만들어 클라이언트 차트로 넘긴다(함수 prop 금지).
// 색은 항목 고정 순서(stableGroupKeys·DIVISIONS)로 정해 순위가 바뀌어도 같은 항목은 같은 색.
import { bucketLabel } from '@/lib/garden/menu-sales';
import { DIVISIONS, partialBuckets, stableGroupKeys, type Division, type PeriodReport, type Trend } from '@/lib/garden/sales-report';
import { salesHref, type SalesQuery } from '@/lib/garden/sales-report-url';
import { colorMap } from './charts/chart-colors';
import type { Series } from './charts/TrendLines';
import type { CompareItem } from './charts/CompareLines';
import type { RankItem } from './charts/RankBars';
import type { ShareLine } from './charts/ShareSlope';

export type ChartData = {
  labels: string[];
  /** 고른 기간에 일부만 걸친 칸(첫·끝) — 선을 점선으로 */
  partial: boolean[];
  stack: Series[];
  stackTitle: string;
  compare: CompareItem[];
  compareInitial: string[];
  share: ShareLine[];
  rank: RankItem[];
  rankLegend: { label: string; color: string }[];
};

const sumArr = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] ?? 0));

export function buildChartData(report: PeriodReport, prev: PeriodReport, trend: Trend, q: SalesQuery): ChartData {
  // 월별이 해를 넘기면 '12월'이 두 번 나오므로 'YY.M' 으로
  const multiYear = trend.gran === 'month' && new Set(trend.buckets.map((b) => b.slice(0, 4))).size > 1;
  // 주는 '11.2주'로 짧게(폰에서 시점 이름이 덜 솎이게) — 표(TrendTable)는 기존 bucketLabel 그대로
  const labels = trend.buckets.map((b) =>
    multiYear
      ? `${b.slice(2, 4)}.${Number(b.slice(5, 7))}`
      : trend.gran === 'week'
        ? `${Number(b.slice(5, 7))}.${Number(b.slice(8, 10))}주`
        : bucketLabel(b, trend.gran),
  );
  const partial = partialBuckets(trend.buckets, { from: q.from, to: q.to }, q.gran);
  const groupRows = trend.rows.filter((r) => r.isGroup);
  const unit = trend.gran === 'month' ? '월별' : '주별';

  if (!q.div) {
    // 전체 — 쌓기·비중·순위 색은 대분류, 비교 항목은 대분류 + 상품군
    const divs = DIVISIONS.filter((d) => report.divisions.some((x) => x.division === d));
    const prevDiv = (d: string) => prev.divisions.find((x) => x.division === d);
    const color = colorMap(divs);
    const n = labels.length;
    const divSeries: Series[] = divs.map((d) => {
      const rows = groupRows.filter((r) => r.sub === d);
      return {
        key: `div:${d}`,
        label: d,
        color: color[d],
        qty: rows.reduce((s, r) => sumArr(s, r.qty), Array(n).fill(0)),
        supply: rows.reduce((s, r) => sumArr(s, r.supply), Array(n).fill(0)),
      };
    });
    const groupItems: CompareItem[] = stableGroupKeys(groupRows.map((r) => r.key)).map((k) => {
      const r = groupRows.find((x) => x.key === k)!;
      return { key: r.key, label: `${r.sub} · ${r.label}`, isGroup: false, qty: r.qty, supply: r.supply, total: { qty: r.totalQty, supply: r.totalSupply } };
    });
    return {
      labels,
      partial,
      stack: divSeries,
      stackTitle: `${unit} 대분류`,
      compare: [
        ...divSeries.map((s) => ({ key: s.key, label: s.label, isGroup: true, qty: s.qty, supply: s.supply, total: { qty: 0, supply: 0 } })),
        ...groupItems,
      ],
      compareInitial: divSeries.map((s) => s.key),
      share: report.divisions.map((d) => ({
        key: d.division,
        label: d.division,
        href: salesHref(q, { div: d.division as Division }),
        color: color[d.division],
        qty: d.qty,
        supply: d.supply,
        prevQty: prevDiv(d.division)?.qty ?? 0,
        prevSupply: prevDiv(d.division)?.supply ?? 0,
      })),
      rank: report.products.map((p) => ({
        key: `${p.division}|${p.group}|${p.name}`,
        label: p.name,
        groupLabel: `${p.division} · ${p.group}`,
        color: color[p.division],
        qty: p.qty,
        supply: p.supply,
        takeoutQty: p.takeoutQty,
      })),
      rankLegend: divs.map((d) => ({ label: d, color: color[d] })),
    };
  }

  // 대분류 선택 — 색은 상품군, 비교 항목은 상품군 + 상품
  const keys = stableGroupKeys(groupRows.map((r) => r.key));
  const color = colorMap(keys);
  const byKey = new Map(groupRows.map((r) => [r.key, r]));
  const stack: Series[] = keys.map((k) => {
    const r = byKey.get(k)!;
    return { key: k, label: r.label, color: color[k], qty: r.qty, supply: r.supply };
  });
  // 비교 칩 순서: 상품군 → 그 상품군의 상품(판매량 순). trend.rows 가 이미 그 순서.
  const compare: CompareItem[] = [];
  for (const k of keys) {
    const g = byKey.get(k)!;
    compare.push({ key: g.key, label: g.label, isGroup: true, qty: g.qty, supply: g.supply, total: { qty: g.totalQty, supply: g.totalSupply } });
    for (const p of trend.rows.filter((r) => !r.isGroup && r.key.startsWith(k + '|'))) {
      compare.push({ key: p.key, label: p.label, isGroup: false, qty: p.qty, supply: p.supply, total: { qty: p.totalQty, supply: p.totalSupply } });
    }
  }
  const groupKey = (g: string) => `${q.div}|${g}`;
  return {
    labels,
    partial,
    stack,
    stackTitle: `${unit} 상품군`,
    compare,
    compareInitial: keys.slice(0, 6),
    share: keys.map((k) => {
      const g = report.groups.find((x) => groupKey(x.group) === k);
      const pg = prev.groups.find((x) => groupKey(x.group) === k);
      return { key: k, label: byKey.get(k)!.label, color: color[k], qty: g?.qty ?? 0, supply: g?.supply ?? 0, prevQty: pg?.qty ?? 0, prevSupply: pg?.supply ?? 0 };
    }),
    rank: report.products.map((p) => ({
      key: `${p.division}|${p.group}|${p.name}`,
      label: p.name,
      groupLabel: p.group,
      color: color[groupKey(p.group)] ?? color[keys[0]],
      qty: p.qty,
      supply: p.supply,
      takeoutQty: p.takeoutQty,
    })),
    rankLegend: keys.map((k) => ({ label: byKey.get(k)!.label, color: color[k] })),
  };
}

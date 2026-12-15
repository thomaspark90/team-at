import { changePct, type PeriodReport, type Range } from '@/lib/garden/sales-report';
import { cnt, md, pct, signedPct, won } from './format';

// 기간 합계 숫자 4개 — 판매량 · 매출 · 하루 평균 매출 · 포장 비중. 직전 같은 길이 기간과 비교.
function Kpi({ label, value, unit, note }: { label: string; value: string; unit: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className="tabular text-title">
        {value}
        <span className="ml-1 text-body text-muted-foreground">{unit}</span>
      </span>
      {note && <span className="tabular text-caption text-muted-foreground">{note}</span>}
    </div>
  );
}

export default function SalesKpis({ now, prev, prevRange }: { now: PeriodReport; prev: PeriodReport; prevRange: Range }) {
  const perDay = now.days > 0 ? now.total.supply / now.days : 0;
  const prevPerDay = prev.days > 0 ? prev.total.supply / prev.days : 0;
  const vs = `직전 기간(${md(prevRange.from)}~${md(prevRange.to)}) 대비`;
  return (
    <div className="ta-surface grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-4">
      <Kpi label="판매량" value={cnt(now.total.qty)} unit="개" note={`${vs} ${signedPct(changePct(now.total.qty, prev.total.qty))}`} />
      <Kpi label="매출 (공급가액 · VAT 별도)" value={won(now.total.supply)} unit="원" note={`${vs} ${signedPct(changePct(now.total.supply, prev.total.supply))}`} />
      <Kpi label={`하루 평균 매출 (영업 ${now.days}일)`} value={won(perDay)} unit="원" note={`${vs} ${signedPct(changePct(perDay, prevPerDay))}`} />
      <Kpi label="포장 비중 (판매량 기준)" value={pct(now.total.takeoutQty, now.total.qty)} unit="" note="POS에 '(take out)'으로 찍힌 상품" />
    </div>
  );
}

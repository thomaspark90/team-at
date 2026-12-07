import Link from 'next/link';
import { bucketLabel } from '@/lib/garden/menu-sales';
import type { Trend } from '@/lib/garden/sales-report';
import { salesHref, type SalesQuery } from '@/lib/garden/sales-report-url';
import { cnt, won } from './format';

// 기간 단위(주·월)별 판매량 표 — 상품군 소계(굵게) 아래 상품. 칸에 마우스를 올리면 매출이 보인다.
// 첫·끝 칸은 기간에 걸친 일부일 수 있다(예: 주 단위에서 기간이 수요일에 시작).
export default function TrendTable({ trend, q }: { trend: Trend; q: SalesQuery }) {
  if (trend.rows.length === 0) return null;
  const { buckets, gran } = trend;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="m-0 text-title">{gran === 'month' ? '월별' : '주별'} 판매량</h2>
        <div className="flex items-center gap-4 text-body">
          <Link href={salesHref(q, { gran: 'week' })} className={`fc-txt ${gran === 'week' ? 'on' : ''}`}>
            주별
          </Link>
          <Link href={salesHref(q, { gran: 'month' })} className={`fc-txt ${gran === 'month' ? 'on' : ''}`}>
            월별
          </Link>
        </div>
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: 개 · {gran === 'week' ? '주는 월요일 시작' : '월'} · 첫·끝 칸은 고른 기간에 걸친 일부일 수 있어요 · 칸에 마우스를 올리면 매출(원, VAT 별도)
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-body">
          <thead>
            <tr className="text-caption text-muted-foreground">
              <th className="sticky left-0 z-10 min-w-[160px] bg-background py-2 pr-4 text-left font-normal">{q.div ? '상품군 · 상품' : '대분류 · 상품군'}</th>
              {buckets.map((b) => (
                <th key={b} className="tabular whitespace-nowrap px-2 py-2 text-right font-normal">
                  {bucketLabel(b, gran)}
                </th>
              ))}
              <th className="whitespace-nowrap py-2 pl-3 text-right font-normal">합계</th>
            </tr>
          </thead>
          <tbody>
            {trend.rows.map((r) => (
              <tr key={r.key} className={r.isGroup ? 'fc-shade-t font-medium' : ''}>
                <td className={`sticky left-0 z-10 bg-background py-2 pr-4 ${r.isGroup ? '' : 'pl-4 text-muted-foreground'}`}>
                  {r.sub && <span className="mr-2 text-caption text-muted-foreground">{r.sub}</span>}
                  {r.label}
                </td>
                {r.qty.map((v, i) => (
                  <td key={buckets[i]} title={`${bucketLabel(buckets[i], gran)} · ${cnt(v)}개 · ${won(r.supply[i])}원`} className={`tabular px-2 py-2 text-right ${v === 0 ? 'text-muted-foreground' : ''}`}>
                    {v === 0 ? '·' : cnt(v)}
                  </td>
                ))}
                <td className="tabular py-2 pl-3 text-right">{cnt(r.totalQty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

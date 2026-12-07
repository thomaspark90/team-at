import Link from 'next/link';
import { type Division, type PeriodReport } from '@/lib/garden/sales-report';
import { salesHref, type SalesQuery } from '@/lib/garden/sales-report-url';
import { cnt, pct, won } from './format';

// 카테고리 표 — 전체 보기에선 대분류별, 대분류를 고르면 그 안의 상품군별(커피·차·과일음료 등) 같은 지표.
// 표는 가로 괘선만(fc-shade-t). 금액은 공급가액(VAT 별도).
export default function GroupTable({ report, q }: { report: PeriodReport; q: SalesQuery }) {
  const { total } = report;
  const lines: { key: string; label: string; sub?: string; href?: string; qty: number; supply: number; takeoutQty: number; products?: number }[] = q.div
    ? report.groups.map((g) => ({ key: g.group, label: g.group, qty: g.qty, supply: g.supply, takeoutQty: g.takeoutQty, products: g.products }))
    : report.divisions.map((d) => ({
        key: d.division,
        label: d.division,
        href: salesHref(q, { div: d.division as Division }),
        sub: report.groups.filter((g) => g.division === d.division).map((g) => g.group).join(' · '),
        qty: d.qty,
        supply: d.supply,
        takeoutQty: d.takeoutQty,
      }));
  if (lines.length === 0) return null;

  return (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 text-title">{q.div ? `${q.div} › 상품군별` : '대분류별'}</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-body">
          <thead>
            <tr className="text-caption text-muted-foreground">
              <th className="py-2 text-left font-normal">{q.div ? '상품군' : '대분류'}</th>
              <th className="py-2 text-right font-normal">판매량(개)</th>
              <th className="py-2 text-right font-normal">판매량 비중</th>
              <th className="py-2 text-right font-normal">매출(원)</th>
              <th className="py-2 text-right font-normal">매출 비중</th>
              <th className="py-2 text-right font-normal">개당 매출(원)</th>
              <th className="py-2 text-right font-normal">포장 비중</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key} className="fc-shade-t">
                <td className="py-3 pr-4">
                  {l.href ? (
                    <Link href={l.href} className="fc-go">
                      {l.label}
                    </Link>
                  ) : (
                    <span>{l.label}</span>
                  )}
                  {l.sub && <div className="text-caption text-muted-foreground">{l.sub}</div>}
                  {l.products != null && <span className="ml-2 text-caption text-muted-foreground">상품 {l.products}개</span>}
                </td>
                <td className="tabular py-3 text-right">{cnt(l.qty)}</td>
                <td className="tabular py-3 text-right text-muted-foreground">{pct(l.qty, total.qty)}</td>
                <td className="tabular py-3 text-right">{won(l.supply)}</td>
                <td className="tabular py-3 text-right text-muted-foreground">{pct(l.supply, total.supply)}</td>
                <td className="tabular py-3 text-right text-muted-foreground">{l.qty > 0 ? won(l.supply / l.qty) : '—'}</td>
                <td className="tabular py-3 text-right text-muted-foreground">{pct(l.takeoutQty, l.qty)}</td>
              </tr>
            ))}
            <tr className="fc-shade-t font-medium">
              <td className="py-3">합계</td>
              <td className="tabular py-3 text-right">{cnt(total.qty)}</td>
              <td className="py-3" />
              <td className="tabular py-3 text-right">{won(total.supply)}</td>
              <td className="py-3" />
              <td className="tabular py-3 text-right text-muted-foreground">{total.qty > 0 ? won(total.supply / total.qty) : '—'}</td>
              <td className="tabular py-3 text-right text-muted-foreground">{pct(total.takeoutQty, total.qty)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

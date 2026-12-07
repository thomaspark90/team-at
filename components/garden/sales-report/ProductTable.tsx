import type { PeriodReport } from '@/lib/garden/sales-report';
import { cnt, pct, won } from './format';

// 상품별 기간 합계 — 판매량 많은 순. 매장·포장 상품은 한 줄(포장 비중 열로 구분).
export default function ProductTable({ report, showDivision }: { report: PeriodReport; showDivision: boolean }) {
  const { products, total } = report;
  if (products.length === 0) return null;
  return (
    <section className="flex flex-col gap-4">
      <h2 className="m-0 text-title">상품별 판매량</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-body">
          <thead>
            <tr className="text-caption text-muted-foreground">
              <th className="w-10 py-2 text-left font-normal">순위</th>
              <th className="py-2 text-left font-normal">상품</th>
              <th className="py-2 text-left font-normal">{showDivision ? '대분류 · 상품군' : '상품군'}</th>
              <th className="py-2 text-right font-normal">판매량(개)</th>
              <th className="py-2 text-right font-normal">포장 비중</th>
              <th className="py-2 text-right font-normal">매출(원)</th>
              <th className="py-2 text-right font-normal">매출 비중</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p, i) => (
              <tr key={`${p.division}|${p.group}|${p.name}`} className="fc-shade-t">
                <td className="tabular py-2.5 text-muted-foreground">{i + 1}</td>
                <td className="py-2.5 pr-4">{p.name}</td>
                <td className="py-2.5 pr-4 text-muted-foreground">{showDivision ? `${p.division} · ${p.group}` : p.group}</td>
                <td className="tabular py-2.5 text-right">{cnt(p.qty)}</td>
                <td className="tabular py-2.5 text-right text-muted-foreground">{p.takeoutQty > 0 ? pct(p.takeoutQty, p.qty) : '—'}</td>
                <td className="tabular py-2.5 text-right">{won(p.supply)}</td>
                <td className="tabular py-2.5 text-right text-muted-foreground">{pct(p.supply, total.supply)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

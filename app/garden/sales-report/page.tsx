import { redirect } from 'next/navigation';
import { createClient, getSessionUser } from '@/lib/supabase/server';
import { isOwner } from '@/lib/finance/access';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import SalesControls from '@/components/garden/sales-report/SalesControls';
import SalesKpis from '@/components/garden/sales-report/SalesKpis';
import GroupTable from '@/components/garden/sales-report/GroupTable';
import ProductTable from '@/components/garden/sales-report/ProductTable';
import TrendTable from '@/components/garden/sales-report/TrendTable';
import { md } from '@/components/garden/sales-report/format';
import { fetchItemRows } from '@/lib/garden/menu-sales';
import {
  buildPeriodReport,
  buildTrend,
  classifyRows,
  daysBetween,
  parseRange,
  previousRange,
  quickRanges,
} from '@/lib/garden/sales-report';
import { parseDivision, parseGran, parseStore, type SalesQuery } from '@/lib/garden/sales-report-url';

// 세일즈 — 대표 전용(2026-12-07). POS 품목 행(토스 양재천 · 페이히어 판교)을 대분류 › 상품군 › 상품으로 묶어
// 고른 기간의 판매량·매출과 주별·월별 추이를 본다. 기존 '분석 › 상품 추이'(/garden/sales)는 그대로 둔다.
// 내비 노출은 GardenNav 의 ownerOnly, 실제 차단은 여기서 한다(행 없는 계정 = 탭 전체 허용이라 미들웨어로는 못 막는다).
export const dynamic = 'force-dynamic';

export default async function GardenSalesReportPage({
  searchParams,
}: {
  searchParams: { store?: string; from?: string; to?: string; div?: string; gran?: string };
}) {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect('/');
  if (!isOwner(user.email)) redirect('/garden');

  const store = parseStore(searchParams.store);
  const all = await fetchItemRows(supabase, { brand: 'garden', since: '2020-01-01' }).catch(() => []);
  const rows = classifyRows(store === 'all' ? all : all.filter((r) => r.store === store));

  if (rows.length === 0) {
    return (
      <PageShell nav={<GardenNav />} width="wide">
        <p className="m-0 text-body text-muted-foreground">이 지점의 상품별 POS 기록이 아직 없어요. 회계 › 자료 입력에서 매출리포트를 올리면 나타납니다.</p>
      </PageShell>
    );
  }

  let first = rows[0].row.sale_date;
  let last = first;
  for (const c of rows) {
    if (c.row.sale_date < first) first = c.row.sale_date;
    if (c.row.sale_date > last) last = c.row.sale_date;
  }
  const quick = quickRanges(first, last);
  const range = parseRange(searchParams.from, searchParams.to, quick.find((r) => r.key === '30d')!.range);
  const div = parseDivision(searchParams.div);
  // 추이 단위 기본값: 기간이 석 달 이상이면 월별, 아니면 주별
  const gran = parseGran(searchParams.gran) ?? (daysBetween(range.from, range.to) >= 90 ? 'month' : 'week');
  const q: SalesQuery = { store, from: range.from, to: range.to, div, gran };

  const prevRange = previousRange(range);
  const now = buildPeriodReport(rows, range, div);
  const prev = buildPeriodReport(rows, prevRange, div);
  const trend = buildTrend(rows, range, gran, div);
  const divisionsWithData = buildPeriodReport(rows, { from: first, to: last }).divisions.map((d) => d.division);

  return (
    <PageShell nav={<GardenNav />} width="wide">
      <div className="flex flex-col gap-3">
        <SalesControls q={q} quick={quick} divisionsWithData={divisionsWithData} />
        <p className="m-0 text-caption text-muted-foreground">
          {md(range.from)} ~ {md(range.to)} · POS 상품 기록 기준(공급가액, VAT 별도) · 데이터 {first} ~ {last}
          {store !== 'yangjae' && ' · 판교 상품 기록은 페이히어 업로드분까지'} · 진동벨 번호 행 제외
        </p>
      </div>
      <div className="mt-8 divide-y divide-border">
        {now.total.qty === 0 && now.total.supply === 0 ? (
          <section className="py-[54px]">
            <p className="m-0 text-body text-muted-foreground">고른 기간에 판매 기록이 없어요. 기간을 바꿔 보세요.</p>
          </section>
        ) : (
          <>
            <div className="py-[54px]">
              <SalesKpis now={now} prev={prev} prevRange={prevRange} />
            </div>
            <div className="py-[54px]">
              <GroupTable report={now} q={q} />
            </div>
            <div className="py-[54px]">
              <TrendTable trend={trend} q={q} />
            </div>
            <div className="py-[54px]">
              <ProductTable report={now} showDivision={!div} />
            </div>
          </>
        )}
      </div>
    </PageShell>
  );
}

export const metadata = { title: '세일즈' };

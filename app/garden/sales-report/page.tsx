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
import TrendPeriod from '@/components/garden/sales-report/TrendPeriod';
import ChartSection from '@/components/garden/sales-report/ChartSection';
import DailyChart from '@/components/garden/sales-report/charts/DailyChart';
import ShareSlope from '@/components/garden/sales-report/charts/ShareSlope';
import HourLines from '@/components/garden/sales-report/charts/HourLines';
import GramLine from '@/components/garden/sales-report/charts/GramLine';
import CompareLines from '@/components/garden/sales-report/charts/CompareLines';
import RankBars from '@/components/garden/sales-report/charts/RankBars';
import { buildChartData } from '@/components/garden/sales-report/chart-data';
import Link from 'next/link';
import { md } from '@/components/garden/sales-report/format';
import { fetchItemRows } from '@/lib/garden/menu-sales';
import { buildGramTrend, buildHourItems, fetchHourRows } from '@/lib/garden/sales-hours';
import { GRAM_PRODUCTS } from '@/lib/finance/gramProducts';
import {
  buildDaily,
  buildPeriodReport,
  buildTrend,
  classifyRows,
  daysBetween,
  parseRange,
  previousRange,
  quickRanges,
  trendQuickRanges,
} from '@/lib/garden/sales-report';
import { parseDivision, parseGran, parseStore, salesHref, type SalesQuery } from '@/lib/garden/sales-report-url';

// 세일즈 — 대표 전용(2026-12-07). POS 품목 행(토스 양재천 · 페이히어 판교)을 대분류 › 상품군 › 상품으로 묶어
// 고른 기간의 판매량·매출과 주별·월별 추이를 본다. 기존 '분석 › 상품 추이'(/garden/sales)는 그대로 둔다.
// 내비 노출은 GardenNav 의 ownerOnly, 실제 차단은 여기서 한다(행 없는 계정 = 탭 전체 허용이라 미들웨어로는 못 막는다).
export const dynamic = 'force-dynamic';

export default async function GardenSalesReportPage({
  searchParams,
}: {
  searchParams: { store?: string; from?: string; to?: string; div?: string; gran?: string; tfrom?: string; tto?: string };
}) {
  const supabase = await createClient();
  const user = await getSessionUser(supabase);
  if (!user) redirect('/');
  if (!isOwner(user.email)) redirect('/garden');

  const store = parseStore(searchParams.store);
  // 데이터 첫·마지막 날만 먼저(빠른 기간 버튼 기준) → 고른 기간 + 직전 기간 행만 받는다(2026-12-07 속도 개선,
  // 예전엔 전 기간 약 2.7만 행을 매번 조회).
  const edge = async (ascending: boolean) => {
    let q = supabase.schema('finance').from('dashboard_pos_items').select('sale_date').eq('brand', 'garden').not('category', 'in', '("#","진동벨")');
    if (store !== 'all') q = q.eq('store', store);
    const { data } = await q.order('sale_date', { ascending }).limit(1);
    return (data?.[0] as { sale_date: string } | undefined)?.sale_date;
  };
  const [first, last] = await Promise.all([edge(true), edge(false)]);

  if (!first || !last) {
    return (
      <PageShell nav={<GardenNav />} width="wide">
        <p className="m-0 text-body text-muted-foreground">이 지점의 상품별 POS 기록이 아직 없어요. 회계 › 자료 입력에서 매출리포트를 올리면 나타납니다.</p>
      </PageShell>
    );
  }

  const quick = quickRanges(first, last);
  const range = parseRange(searchParams.from, searchParams.to, quick.find((r) => r.key === '30d')!.range);
  const div = parseDivision(searchParams.div);
  // 추이 그래프만의 기간(2026-12-11) — tfrom·tto 가 있으면 위 기간과 따로, 없으면 위 기간 그대로. 데이터 범위 안으로 자른다.
  const ownTrend = !!(searchParams.tfrom || searchParams.tto);
  const trendRaw = ownTrend ? parseRange(searchParams.tfrom, searchParams.tto, range) : range;
  const trendRange = ownTrend
    ? { from: trendRaw.from < first ? first : trendRaw.from > last ? last : trendRaw.from, to: trendRaw.to > last ? last : trendRaw.to < first ? first : trendRaw.to }
    : range;
  // 추이 단위 기본값: 추이 기간이 석 달 이상이면 월별, 아니면 주별
  const gran = parseGran(searchParams.gran) ?? (daysBetween(trendRange.from, trendRange.to) >= 90 ? 'month' : 'week');
  const q: SalesQuery = { store, from: range.from, to: range.to, div, gran, ...(ownTrend ? { tfrom: trendRange.from, tto: trendRange.to } : {}) };

  const prevRange = previousRange(range);
  // 받아올 범위 = 직전 + 이번 기간에 추이 기간까지 덮게
  const since = trendRange.from < prevRange.from ? trendRange.from : prevRange.from;
  const until = trendRange.to > range.to ? trendRange.to : range.to;
  const hourSince = trendRange.from < range.from ? trendRange.from : range.from;
  // 시간대 행은 양재천(토스)만 있다 — 판교만 볼 땐 조회하지 않는다
  const [itemRows, hourRows] = await Promise.all([
    fetchItemRows(supabase, { brand: 'garden', since, until, store: store === 'all' ? undefined : store }).catch(() => []),
    store === 'pangyo' ? Promise.resolve([]) : fetchHourRows(supabase, { since: hourSince, until, store: 'yangjae' }).catch(() => []),
  ]);
  const rows = classifyRows(itemRows);
  const now = buildPeriodReport(rows, range, div);
  const prev = buildPeriodReport(rows, prevRange, div);
  const trend = buildTrend(rows, trendRange, gran, div);
  // 대분류 탭은 받아온 범위(직전 + 이번 기간)에 기록이 있는 것만
  const divisionsWithData = buildPeriodReport(rows, { from: prevRange.from, to: range.to }).divisions.map((d) => d.division);
  const daily = buildDaily(rows, range, div);
  // 추이 그래프는 전체에서도 상품 체크 칩이 필요해 상품 줄까지 든 추이로(표는 trend 그대로)
  const charts = buildChartData(now, prev, div ? trend : buildTrend(rows, trendRange, gran, undefined, { products: true }), q, trendRange);
  const hourItems = buildHourItems(hourRows, range, div);
  // 브런치바 접시당 평균 g — 브런치를 골랐을 때만(시안 4-A). 0접시 칸은 뺀다.
  const gramRule = GRAM_PRODUCTS.find((r) => r.product === '브런치바');
  const gramPoints =
    div === '브런치' && gramRule
      ? (buildGramTrend(hourRows, trend.buckets, trendRange, gran) ?? [])
          .map((p, i) => ({ label: charts.labels[i], grams: p.grams ?? 0, plates: p.plates, partial: charts.partial[i] }))
          .filter((p) => p.plates > 0)
      : [];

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
            <ChartSection title="요약">
              <SalesKpis now={now} prev={prev} prevRange={prevRange} />
              <DailyChart data={daily} />
            </ChartSection>
            {hourItems && (
              <ChartSection title="언제 팔리나 — 시간대별">
                <HourLines key={`${q.div ?? 'all'}|${q.store}|${q.from}|${q.to}`} data={hourItems} note={store === 'all' ? '시간대 기록은 양재천만' : undefined} />
              </ChartSection>
            )}
            <ChartSection title={div ? `${div} › 상품군별 비중` : '대분류별 비중'} table={<GroupTable report={now} q={q} />}>
              <ShareSlope lines={charts.share} periods={[`직전 ${md(prevRange.from)}~${md(prevRange.to)}`, `이번 ${md(range.from)}~${md(range.to)}`]} />
            </ChartSection>
            <ChartSection
              title={gran === 'month' ? '월별 추이' : gran === 'week' ? '주별 추이' : '일별 추이'}
              right={
                <div className="flex items-center gap-4 text-body">
                  <Link href={salesHref(q, { gran: 'day' })} className={`fc-txt ${gran === 'day' ? 'on' : ''}`}>
                    일별
                  </Link>
                  <Link href={salesHref(q, { gran: 'week' })} className={`fc-txt ${gran === 'week' ? 'on' : ''}`}>
                    주별
                  </Link>
                  <Link href={salesHref(q, { gran: 'month' })} className={`fc-txt ${gran === 'month' ? 'on' : ''}`}>
                    월별
                  </Link>
                </div>
              }
              table={<TrendTable trend={trend} q={q} />}
            >
              <TrendPeriod q={q} range={trendRange} quick={trendQuickRanges(first, last)} first={first} last={last} />
              <CompareLines
                key={`${q.div ?? 'all'}|${q.store}|${q.gran}`}
                title={charts.trendTitle}
                labels={charts.labels}
                tipTitles={charts.tipTitles}
                note={charts.note}
                gaps={charts.gaps}
                partial={charts.partial}
                items={charts.compare}
                initial={charts.compareInitial}
              />
            </ChartSection>
            {gramPoints.length > 0 && gramRule && (
              <ChartSection title="브런치바 무게">
                <GramLine points={gramPoints} partial={gramPoints.map((p) => p.partial)} priceLabel={gramRule.priceLabel} />
              </ChartSection>
            )}
            <ChartSection title="상품별" table={<ProductTable report={now} showDivision={!div} />}>
              <RankBars items={charts.rank} legend={charts.rankLegend} />
            </ChartSection>
          </>
        )}
      </div>
    </PageShell>
  );
}

export const metadata = { title: '세일즈' };

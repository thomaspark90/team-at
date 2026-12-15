import Link from 'next/link';
import { shiftRangeByMonths, type QuickRange, type Range } from '@/lib/garden/sales-report';
import { SALES_REPORT_PATH, salesHref, type SalesQuery } from '@/lib/garden/sales-report-url';
import { md } from './format';

// 추이 그래프만의 기간(2026-12-11 대표 지시) — 위에서 고른 기간과 따로, 3개월 단위로 잡고 옮긴다.
// 전부 링크/GET 폼이라 JS 없이 동작한다. '위 기간과 같게'는 tfrom·tto 를 지워 원래대로 돌린다.
const STEP = 3;

export default function TrendPeriod({
  q,
  range,
  quick,
  first,
  last,
}: {
  q: SalesQuery;
  /** 지금 추이 그래프가 보여 주는 기간 */
  range: Range;
  quick: QuickRange[];
  first: string;
  last: string;
}) {
  const own = !!(q.tfrom && q.tto);
  const trendHref = (r: Range) => salesHref(q, { tfrom: r.from, tto: r.to });
  const earlier = shiftRangeByMonths(range, -STEP, first, last);
  const later = shiftRangeByMonths(range, STEP, first, last);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-body">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-caption text-muted-foreground">추이 기간</span>
        <div className="ta-seg" role="group" aria-label="추이 기간">
          {quick.map((r) => (
            <Link key={r.key} href={trendHref(r.range)} scroll={false} className={`ta-seg-item ${own && r.range.from === range.from && r.range.to === range.to ? 'ta-seg-on' : ''}`}>
              {r.label}
            </Link>
          ))}
          <Link href={salesHref(q, { tfrom: undefined, tto: undefined })} scroll={false} className={`ta-seg-item ${own ? '' : 'ta-seg-on'}`}>
            위 기간과 같게
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {earlier ? (
          <Link href={trendHref(earlier)} scroll={false} className="fc-txt" aria-label={`${STEP}개월 앞으로`}>
            ‹ 이전 {STEP}개월
          </Link>
        ) : (
          <span className="text-muted-foreground opacity-60">‹ 이전 {STEP}개월</span>
        )}
        <span className="tabular text-caption text-muted-foreground">
          {range.from.slice(0, 4)}.{md(range.from)} ~ {range.to.slice(0, 4)}.{md(range.to)}
        </span>
        {later ? (
          <Link href={trendHref(later)} scroll={false} className="fc-txt" aria-label={`${STEP}개월 뒤로`}>
            다음 {STEP}개월 ›
          </Link>
        ) : (
          <span className="text-muted-foreground opacity-60">다음 {STEP}개월 ›</span>
        )}
        <form method="get" action={SALES_REPORT_PATH} className="flex flex-wrap items-center gap-2">
          {q.store !== 'yangjae' && <input type="hidden" name="store" value={q.store} />}
          <input type="hidden" name="from" value={q.from} />
          <input type="hidden" name="to" value={q.to} />
          {q.div && <input type="hidden" name="div" value={q.div} />}
          <input type="hidden" name="gran" value={q.gran} />
          <input type="date" name="tfrom" defaultValue={range.from} min={first} max={last} className="ta-input tabular" aria-label="추이 시작일" />
          <span className="text-muted-foreground">~</span>
          <input type="date" name="tto" defaultValue={range.to} min={first} max={last} className="ta-input tabular" aria-label="추이 종료일" />
          <button type="submit" className="fc-txt on" style={{ marginLeft: 6 }}>
            조회
          </button>
        </form>
      </div>
    </div>
  );
}

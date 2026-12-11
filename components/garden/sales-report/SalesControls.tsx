import Link from 'next/link';
import { DIVISIONS, type Division, type QuickRange } from '@/lib/garden/sales-report';
import { SALES_REPORT_PATH, salesHref, type SalesQuery, type SalesStore } from '@/lib/garden/sales-report-url';

// 세일즈 탭 상단 — 지점 · 대분류(밑줄 탭) · 기간(빠른 선택 + 직접 입력). 전부 링크/GET 폼이라 JS 없이 동작한다.
const STORE_TABS: { key: SalesStore; label: string }[] = [
  { key: 'yangjae', label: '양재천' },
  { key: 'pangyo', label: '판교' },
  { key: 'all', label: '두 지점 합계' },
];

export default function SalesControls({
  q,
  quick,
  divisionsWithData,
}: {
  q: SalesQuery;
  quick: QuickRange[];
  divisionsWithData: Division[];
}) {
  const divTabs: { key: Division | undefined; label: string }[] = [
    { key: undefined, label: '전체' },
    ...DIVISIONS.filter((d) => d !== '기타' || divisionsWithData.includes('기타')).map((d) => ({ key: d, label: d })),
  ];
  return (
    <div className="flex flex-col gap-5">
      <div className="fc-bar text-body">
        <div className="fc-bar-main" role="tablist" aria-label="대분류">
          {divTabs.map((t) => (
            <Link key={t.label} href={salesHref(q, { div: t.key })} role="tab" aria-selected={q.div === t.key} className={`fc-tab ${q.div === t.key ? 'on' : ''}`}>
              {t.label}
            </Link>
          ))}
        </div>
        <div className="ta-utabs items-center" style={{ height: 46 }} aria-label="지점">
          {STORE_TABS.map((s) => (
            <Link key={s.key} href={salesHref(q, { store: s.key })} className={`ta-utab ${q.store === s.key ? 'ta-utab-on' : ''}`}>
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-body">
        <div className="ta-seg" role="group" aria-label="기간">
          {quick.map((r) => {
            const on = r.range.from === q.from && r.range.to === q.to;
            return (
              <Link key={r.key} href={salesHref(q, r.range)} className={`ta-seg-item ${on ? 'ta-seg-on' : ''}`}>
                {r.label}
              </Link>
            );
          })}
        </div>
        <form method="get" action={SALES_REPORT_PATH} className="flex flex-wrap items-center gap-2">
          {q.store !== 'yangjae' && <input type="hidden" name="store" value={q.store} />}
          {q.div && <input type="hidden" name="div" value={q.div} />}
          <input type="hidden" name="gran" value={q.gran} />
          {q.tfrom && q.tto && (
            <>
              <input type="hidden" name="tfrom" value={q.tfrom} />
              <input type="hidden" name="tto" value={q.tto} />
            </>
          )}
          <input type="date" name="from" defaultValue={q.from} className="ta-input tabular" aria-label="시작일" />
          <span className="text-muted-foreground">~</span>
          <input type="date" name="to" defaultValue={q.to} className="ta-input tabular" aria-label="종료일" />
          <button type="submit" className="fc-txt on" style={{ marginLeft: 6 }}>
            조회
          </button>
        </form>
      </div>
    </div>
  );
}

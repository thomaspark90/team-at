// 세일즈 탭 — 시간대 행(finance.pos_item_hours) 기반 순수 함수(2026-12-07 대표 결정, 테스트: tests/sales-hours.test.ts).
//  ① '언제 팔리나' — 평일·주말 시간대별 하루 평균(판매량·매출, 공급가액 VAT 별도), 항목별 비교. 시안 1-B + 추가 지시.
//  ② 브런치바 접시당 평균 그램 — 정가(list_price) ÷ 그램당 단가(gramProducts.ts). 시안 4-A.
// 시간대 행은 양재천(토스)만 쌓인다 — 판교(페이히어)는 주문 시각이 없어 비어 있다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { gramRuleFor } from '@/lib/finance/gramProducts';
import { bucketOf, type Granularity } from '@/lib/garden/menu-sales';
import { DIVISIONS, baseProduct, classify, inRange, stableGroupKeys, type Division, type Range } from '@/lib/garden/sales-report';

export type HourRow = {
  sale_date: string;
  hour: number;
  category: string;
  product: string;
  qty: number;
  supply: number;
  list_price: number;
  store?: string | null;
};

/** 토·일 = 주말(UTC 기준 날짜 문자열이라 시간대 영향 없음). */
export const isWeekend = (ymd: string): boolean => {
  const d = new Date(ymd + 'T00:00:00Z').getUTCDay();
  return d === 0 || d === 6;
};

type Avg = { qty: number[]; supply: number[] };
export type HourItem = {
  key: string;
  label: string;
  level: 'top' | 'group' | 'product';
  parent?: string;
  weekday: Avg; // 평일 영업일 하루 평균(시각마다)
  weekend: Avg;
};
export type HourItems = {
  hours: number[]; // 보여 줄 시각(연속 구간)
  weekdayDays: number; // 평균 분모 — 판매가 있었던 날 수(휴무일 제외)
  weekendDays: number;
  items: HourItem[]; // 전체(또는 대분류 전체) → 대분류 → 상품군 → 상품
  initial: string[];
};

/**
 * 평일·주말 시간대별 하루 평균(판매량·매출) — 항목(전체·대분류·상품군·상품)마다(2026-12-07 대표: 시안 1-B + 메뉴도 비교).
 * 분모는 그 묶음에서 가게가 판매한 날 수(항목이 안 팔린 날도 포함 — 월요일 휴무만 빠진다).
 * 양 끝 시각은 전체 매출 하루 평균이 평일·주말 모두 minWon 미만이면 잘라낸다(새벽 늦은 주문, 7시 한두 건 등).
 * 키 규칙은 추이 칩과 같다: 'div:음료' · '음료|커피' · '음료|커피|아메리카노'.
 */
export function buildHourItems(rows: HourRow[], range: Range, division?: Division, minWon = 10_000): HourItems | null {
  type Acc = { label: string; level: HourItem['level']; parent?: string; sum: Record<'weekday' | 'weekend', { qty: number[]; supply: number[] }> };
  const blank = () => ({ qty: Array(24).fill(0), supply: Array(24).fill(0) });
  const acc = new Map<string, Acc>();
  const days = { weekday: new Set<string>(), weekend: new Set<string>() };
  const add = (key: string, label: string, level: Acc['level'], parent: string | undefined, k: 'weekday' | 'weekend', h: number, q: number, v: number) => {
    let a = acc.get(key);
    if (!a) acc.set(key, (a = { label, level, parent, sum: { weekday: blank(), weekend: blank() } }));
    a.sum[k].qty[h] += q;
    a.sum[k].supply[h] += v;
  };
  const totalKey = division ? `div:${division}` : 'all';
  for (const r of rows) {
    if (!inRange(r.sale_date, range)) continue;
    const c = classify(r.category, r.product);
    if (!c) continue;
    const q = Number(r.qty) || 0;
    const v = Number(r.supply) || 0;
    if (q === 0 && v === 0) continue;
    const k = isWeekend(r.sale_date) ? 'weekend' : 'weekday';
    days[k].add(r.sale_date); // 영업일은 대분류와 상관없이 가게 기준
    if (division && c.division !== division) continue;
    const h = Number(r.hour);
    const gk = `${c.division}|${c.group}`;
    add(totalKey, division ? `${division} 전체` : '전체', 'top', undefined, k, h, q, v);
    if (!division) add(`div:${c.division}`, c.division, 'top', undefined, k, h, q, v);
    add(gk, c.group, 'group', undefined, k, h, q, v);
    add(`${gk}|${baseProduct(r.product).name}`, baseProduct(r.product).name, 'product', gk, k, h, q, v);
  }
  const total = acc.get(totalKey);
  if (!total) return null;
  const avg = (sum: number, k: 'weekday' | 'weekend') => (days[k].size ? sum / days[k].size : 0);
  const keep = (h: number) => Math.max(avg(total.sum.weekday.supply[h], 'weekday'), avg(total.sum.weekend.supply[h], 'weekend')) >= minWon;
  let lo = 0;
  let hi = 23;
  while (lo <= hi && !keep(lo)) lo++;
  while (hi >= lo && !keep(hi)) hi--;
  if (lo > hi) return null;
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const pick = (a: Acc, k: 'weekday' | 'weekend'): Avg => ({
    qty: hours.map((h) => avg(a.sum[k].qty[h], k)),
    supply: hours.map((h) => avg(a.sum[k].supply[h], k)),
  });
  const totalOf = (a: Acc) => a.sum.weekday.qty.reduce((s, x) => s + x, 0) + a.sum.weekend.qty.reduce((s, x) => s + x, 0);
  const entries = Array.from(acc.entries());
  const tops = entries
    .filter(([, a]) => a.level === 'top')
    .sort(([ka], [kb]) => (ka === totalKey ? -1 : kb === totalKey ? 1 : DIVISIONS.indexOf(ka.slice(4) as Division) - DIVISIONS.indexOf(kb.slice(4) as Division)));
  const groupKeys = stableGroupKeys(entries.filter(([, a]) => a.level === 'group').map(([k]) => k));
  const ordered = [
    ...tops,
    ...groupKeys.flatMap((gk) => [
      [gk, acc.get(gk)!] as [string, Acc],
      ...entries.filter(([, a]) => a.level === 'product' && a.parent === gk).sort(([, a], [, b]) => totalOf(b) - totalOf(a)),
    ]),
  ];
  return {
    hours,
    weekdayDays: days.weekday.size,
    weekendDays: days.weekend.size,
    items: ordered.map(([key, a]) => ({ key, label: a.label, level: a.level, parent: a.parent, weekday: pick(a, 'weekday'), weekend: pick(a, 'weekend') })),
    initial: [totalKey],
  };
}

export type GramPoint = { bucket: string; plates: number; grams: number | null };

/**
 * 그램 상품(브런치바) 접시당 평균 그램 — 추이와 같은 칸(주·월)으로. 그램 = 정가 합 ÷ 그 날짜의 단가.
 * 정가를 쓰는 이유는 gramProducts.ts 참고(할인·선불권 결제에서 실판매금액이 깎여 그램이 사라진다).
 */
export function buildGramTrend(rows: HourRow[], buckets: string[], range: Range, gran: Granularity, product = '브런치바'): GramPoint[] | null {
  const idx = new Map(buckets.map((b, i) => [b, i]));
  const acc = buckets.map(() => ({ plates: 0, grams: 0 }));
  let any = false;
  for (const r of rows) {
    if (r.product !== product || !inRange(r.sale_date, range)) continue;
    const rule = gramRuleFor('garden', r.store ?? 'yangjae', r.product, r.sale_date);
    const i = idx.get(bucketOf(r.sale_date, gran));
    if (!rule || i === undefined) continue;
    any = true;
    acc[i].plates += Number(r.qty) || 0;
    acc[i].grams += (Number(r.list_price) || 0) / rule.wonPerGram;
  }
  if (!any) return null;
  return buckets.map((b, i) => ({ bucket: b, plates: acc[i].plates, grams: acc[i].plates > 0 ? acc[i].grams / acc[i].plates : null }));
}

// ⚠️ 프로젝트 Max Rows(20000) 이하 — menu-sales.ts PAGE 와 같은 이유.
const PAGE = 20000;

/** 고른 기간의 시간대 행 — 뷰(dashboard_pos_item_hours)라 id 가 없어 유니크 키 순으로 페이지를 넘긴다. 뷰가 없으면 빈 배열. */
export async function fetchHourRows(supabase: SupabaseClient, opts: { since: string; until: string; store?: string }): Promise<HourRow[]> {
  const rows: HourRow[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase
      .schema('finance')
      .from('dashboard_pos_item_hours')
      .select('sale_date, hour, category, product, qty, supply, list_price, store')
      .eq('brand', 'garden')
      .gte('sale_date', opts.since)
      .lte('sale_date', opts.until);
    if (opts.store) q = q.eq('store', opts.store);
    const { data, error } = await q
      .order('sale_date')
      .order('hour')
      .order('category')
      .order('product')
      .order('option')
      .order('store')
      .range(from, from + PAGE - 1);
    if (error) return rows;
    rows.push(...((data ?? []) as unknown as HourRow[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

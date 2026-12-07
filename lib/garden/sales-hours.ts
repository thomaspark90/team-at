// 세일즈 탭 — 시간대 행(finance.pos_item_hours) 기반 순수 함수(2026-12-07 대표 결정, 테스트: tests/sales-hours.test.ts).
//  ① '언제 팔리나' — 평일 vs 주말 시간대별 하루 평균 매출(공급가액, VAT 별도). 시안 1-B.
//  ② 브런치바 접시당 평균 그램 — 정가(list_price) ÷ 그램당 단가(gramProducts.ts). 시안 4-A.
// 시간대 행은 양재천(토스)만 쌓인다 — 판교(페이히어)는 주문 시각이 없어 비어 있다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { gramRuleFor } from '@/lib/finance/gramProducts';
import { bucketOf, type Granularity } from '@/lib/garden/menu-sales';
import { classify, inRange, type Division, type Range } from '@/lib/garden/sales-report';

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

export type DayHourLines = {
  hours: number[]; // 보여 줄 시각(연속 구간)
  weekday: number[]; // 평일 영업일 하루 평균 매출(원)
  weekend: number[];
  weekdayDays: number; // 평균 분모 — 판매가 있었던 날 수(휴무일 제외)
  weekendDays: number;
};

/**
 * 평일·주말 시간대별 하루 평균 매출. 분모는 그 묶음에서 판매가 있었던 날 수(월요일 휴무가 평균을 깎지 않게).
 * 양 끝 시각은 두 선 모두 하루 평균 minWon 미만이면 잘라낸다(새벽 0~2시 늦은 주문, 7시 한두 건 등).
 */
export function buildDayHourLines(rows: HourRow[], range: Range, division?: Division, minWon = 10_000): DayHourLines | null {
  const sums = { weekday: new Map<number, number>(), weekend: new Map<number, number>() };
  const days = { weekday: new Set<string>(), weekend: new Set<string>() };
  for (const r of rows) {
    if (!inRange(r.sale_date, range)) continue;
    const c = classify(r.category, r.product);
    if (!c || (division && c.division !== division)) continue;
    const k = isWeekend(r.sale_date) ? 'weekend' : 'weekday';
    const v = Number(r.supply) || 0;
    if (v === 0 && !(Number(r.qty) > 0)) continue;
    days[k].add(r.sale_date);
    sums[k].set(r.hour, (sums[k].get(r.hour) ?? 0) + v);
  }
  if (days.weekday.size === 0 && days.weekend.size === 0) return null;
  const avg = (k: 'weekday' | 'weekend', h: number) => (days[k].size ? (sums[k].get(h) ?? 0) / days[k].size : 0);
  const keep = (h: number) => Math.max(avg('weekday', h), avg('weekend', h)) >= minWon;
  let lo = 0;
  let hi = 23;
  while (lo <= hi && !keep(lo)) lo++;
  while (hi >= lo && !keep(hi)) hi--;
  if (lo > hi) return null;
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  return {
    hours,
    weekday: hours.map((h) => avg('weekday', h)),
    weekend: hours.map((h) => avg('weekend', h)),
    weekdayDays: days.weekday.size,
    weekendDays: days.weekend.size,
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

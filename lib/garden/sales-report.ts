// 세일즈 탭(대표 전용, 2026-12-07) — POS 품목 행(pos_items)을 대분류 › 상품군 › 상품으로 묶어
// 기간 합계·추이를 만드는 순수 함수 모음. 화면은 app/garden/sales-report, 표시는 components/garden/sales-report.
//
// 분류 규칙(대표 결정 2026-12-07):
//  - 대분류: 음료(커피·차·과일음료) / 브런치 / 베이커리. 그 밖의 POS 카테고리는 '기타'.
//  - 진동벨 번호(양재천 '#' 카테고리, 판교 '진동벨')는 0원 행이라 집계에서 뺀다.
//  - '아메리카노 (take out)' 같은 포장 상품은 매장 상품과 한 줄로 합치고 포장 비중만 따로 센다.
//  - 베이커리 상품군은 상품명 키워드로 나눈 [가정] — 이름이 바뀌면 BAKERY_GROUPS 만 고친다.
// 금액은 공급가액(VAT 별도) 기준 — 손익·지표와 같은 숫자.
import type { ItemRow } from '@/lib/garden/menu-sales';
import { bucketOf, type Granularity } from '@/lib/garden/menu-sales';

export type Division = '음료' | '브런치' | '베이커리' | '기타';
export const DIVISIONS: Division[] = ['음료', '브런치', '베이커리', '기타'];

/** 집계에서 빼는 POS 카테고리 — 진동벨 번호(0원). */
const EXCLUDED_CATEGORIES = new Set(['#', '진동벨']);

const norm = (s: string) => s.replace(/\s+/g, '').toUpperCase();

// 베이커리 상품군 — 위에서부터 처음 맞는 것. 순서 중요('버터크림스콘'은 스콘이 먼저 잡는다).
const BAKERY_GROUPS: { group: string; re: RegExp }[] = [
  { group: '스콘', re: /스콘/ },
  { group: '휘낭시에', re: /휘낭시에/ },
  { group: '샌드위치', re: /잠봉|파스트라미|연어|새몬/ },
  { group: '케이크·디저트', re: /케이크|테린느|크크|크럼블|롤|턴오버/ },
  { group: '식사빵', re: /바게|치아바타|깜빠뉴|브리오슈|식빵/ },
  { group: '버터·곁들임', re: /버터|올리브오일|허니|피스타치오/ },
];

/** POS 카테고리 + 상품명 → 대분류·상품군. 제외 대상이면 null. */
export function classify(category: string, product: string): { division: Division; group: string } | null {
  if (EXCLUDED_CATEGORIES.has(category.trim())) return null;
  const c = norm(category);
  if (c === 'COFFEE') return { division: '음료', group: '커피' };
  if (c === 'TEA') return { division: '음료', group: '차' };
  if (c === 'FRUIT/BEVERAGE') return { division: '음료', group: '과일음료' };
  if (c === '브런치') return { division: '브런치', group: baseProduct(product).name };
  if (c === 'BAKERY') {
    const name = baseProduct(product).name;
    return { division: '베이커리', group: BAKERY_GROUPS.find((g) => g.re.test(name))?.group ?? '기타 베이커리' };
  }
  return { division: '기타', group: category.trim() || '미분류' };
}

/** '아메리카노 (take out)' → { name: '아메리카노', takeout: true }. 괄호 앞 공백 유무·대소문자 무관. */
export function baseProduct(product: string): { name: string; takeout: boolean } {
  const m = product.match(/^(.*?)\s*\(\s*take\s*out\s*\)\s*$/i);
  return m ? { name: m[1].trim(), takeout: true } : { name: product.trim(), takeout: false };
}

// ---------- 기간 ----------

const DAY = 86_400_000;
export const addDays = (ymd: string, n: number): string =>
  new Date(new Date(ymd + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string): number =>
  Math.round((new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime()) / DAY) + 1;

export type Range = { from: string; to: string };
export type QuickRange = { key: string; label: string; range: Range };

/** 빠른 기간 — 오늘이 아니라 '데이터 마지막 날'을 기준으로 잡는다(업로드가 며칠 늦어도 빈 기간이 안 되게). */
export function quickRanges(first: string, last: string): QuickRange[] {
  const monthStart = last.slice(0, 8) + '01';
  const prevMonthEnd = addDays(monthStart, -1);
  const prevMonthStart = prevMonthEnd.slice(0, 8) + '01';
  const clamp = (r: Range): Range => ({ from: r.from < first ? first : r.from, to: r.to });
  return [
    { key: '7d', label: '최근 7일', range: clamp({ from: addDays(last, -6), to: last }) },
    { key: '30d', label: '최근 30일', range: clamp({ from: addDays(last, -29), to: last }) },
    { key: 'month', label: '이번 달', range: clamp({ from: monthStart, to: last }) },
    { key: 'prev', label: '지난달', range: clamp({ from: prevMonthStart, to: prevMonthEnd }) },
    { key: '90d', label: '최근 3개월', range: clamp({ from: addDays(last, -89), to: last }) },
    { key: 'all', label: '전체', range: { from: first, to: last } },
  ];
}

/** 달 더하기 — 그 달에 같은 날이 없으면 말일로(1.31 + 1달 = 2.28). */
export function addMonths(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, lastDay));
  return t.toISOString().slice(0, 10);
}

/** 추이 그래프 전용 빠른 기간 — 3개월 단위(2026-12-11 대표 지시). 데이터 마지막 날 기준, 데이터보다 긴 구간은 뺀다. */
export function trendQuickRanges(first: string, last: string): QuickRange[] {
  const out: QuickRange[] = [];
  for (const n of [3, 6, 9, 12]) {
    const from = addDays(addMonths(last, -n), 1);
    if (from < first) break;
    out.push({ key: `${n}m`, label: `${n}개월`, range: { from, to: last } });
  }
  out.push({ key: 'all', label: '전체', range: { from: first, to: last } });
  return out;
}

/** 추이 기간을 n달(±) 옮긴다 — 데이터 범위를 벗어나면 그 끝에 붙이고, 더 못 가면 null. */
export function shiftRangeByMonths(r: Range, n: number, first: string, last: string): Range | null {
  if (n < 0 ? r.from <= first : r.to >= last) return null;
  let from = addMonths(r.from, n);
  let to = addMonths(r.to, n);
  if (from < first) from = first;
  if (to > last) to = last;
  return from <= to ? { from, to } : null;
}

/** 같은 길이의 직전 기간 — 증감 비교용. */
export const previousRange = (r: Range): Range => {
  const len = daysBetween(r.from, r.to);
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
};

const isYmd = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** URL 값 → 유효 기간. 잘못됐거나 비었으면 fallback, 순서가 뒤집히면 바로잡는다. */
export function parseRange(from: string | undefined, to: string | undefined, fallback: Range): Range {
  const f = isYmd(from) ? from : fallback.from;
  const t = isYmd(to) ? to : fallback.to;
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}

// ---------- 집계 ----------

export type Tally = { qty: number; supply: number; takeoutQty: number };
const zero = (): Tally => ({ qty: 0, supply: 0, takeoutQty: 0 });
const add = (t: Tally, qty: number, supply: number, takeout: boolean) => {
  t.qty += qty;
  t.supply += supply;
  if (takeout) t.takeoutQty += qty;
};

export type ProductLine = Tally & { name: string; division: Division; group: string };
export type GroupLine = Tally & { group: string; division: Division; products: number };
export type DivisionLine = Tally & { division: Division };

export type PeriodReport = {
  total: Tally;
  days: number; // 판매가 있었던 날 수
  divisions: DivisionLine[]; // 매출 많은 순
  groups: GroupLine[]; // 매출 많은 순
  products: ProductLine[]; // 판매량 많은 순
};

type Classified = { row: ItemRow; division: Division; group: string; name: string; takeout: boolean };

/** 분류를 붙이고 제외 행을 걸러낸다 — 기간·대분류 필터 전에 한 번만. */
export function classifyRows(rows: ItemRow[]): Classified[] {
  const out: Classified[] = [];
  for (const row of rows) {
    const c = classify(row.category, row.product);
    if (!c) continue;
    const b = baseProduct(row.product);
    out.push({ row, division: c.division, group: c.group, name: b.name, takeout: b.takeout });
  }
  return out;
}

export const inRange = (ymd: string, r: Range) => ymd >= r.from && ymd <= r.to;

/** 기간·대분류(없으면 전체)로 잘라 합계를 만든다. */
export function buildPeriodReport(rows: Classified[], range: Range, division?: Division): PeriodReport {
  const total = zero();
  const dates = new Set<string>();
  const divs = new Map<Division, DivisionLine>();
  const groups = new Map<string, GroupLine & { names: Set<string> }>();
  const products = new Map<string, ProductLine>();

  for (const c of rows) {
    if (!inRange(c.row.sale_date, range)) continue;
    if (division && c.division !== division) continue;
    const qty = Number(c.row.qty) || 0;
    const supply = Number(c.row.supply) || 0;
    add(total, qty, supply, c.takeout);
    if (qty !== 0 || supply !== 0) dates.add(c.row.sale_date);

    const d = divs.get(c.division) ?? { division: c.division, ...zero() };
    add(d, qty, supply, c.takeout);
    divs.set(c.division, d);

    const gk = `${c.division}|${c.group}`;
    const g = groups.get(gk) ?? { division: c.division, group: c.group, products: 0, names: new Set<string>(), ...zero() };
    add(g, qty, supply, c.takeout);
    g.names.add(c.name);
    groups.set(gk, g);

    const pk = `${c.division}|${c.group}|${c.name}`;
    const p = products.get(pk) ?? { name: c.name, division: c.division, group: c.group, ...zero() };
    add(p, qty, supply, c.takeout);
    products.set(pk, p);
  }

  return {
    total,
    days: dates.size,
    divisions: Array.from(divs.values()).sort((a, b) => DIVISIONS.indexOf(a.division) - DIVISIONS.indexOf(b.division)),
    groups: Array.from(groups.values())
      .map(({ names, ...g }) => ({ ...g, products: names.size }))
      .sort((a, b) => b.supply - a.supply),
    products: Array.from(products.values()).sort((a, b) => b.qty - a.qty || b.supply - a.supply),
  };
}

// ---------- 추이(상품 × 기간 단위) ----------

export type TrendRow = { key: string; label: string; sub?: string; qty: number[]; supply: number[]; totalQty: number; totalSupply: number; isGroup: boolean };
export type Trend = { gran: Granularity; buckets: string[]; rows: TrendRow[] };

/** 기간 안의 버킷 목록(빈 버킷 포함). 주=월요일 시작, 월='YYYY-MM'. */
export function bucketsInRange(range: Range, gran: Granularity): string[] {
  const out: string[] = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    const b = bucketOf(d, gran);
    if (out[out.length - 1] !== b) out.push(b);
  }
  return out;
}

/**
 * 상품군 소계 줄 + 그 아래 상품 줄. 상품군은 매출 순, 상품은 판매량 순.
 * division 이 없으면(전체) 상품 줄 없이 대분류·상품군 줄만 — 상품 수가 많아 표가 길어지지 않게.
 * opts.products: 전체에서도 상품 줄을 넣는다(추이 그래프의 상품 체크 칩용, 2026-12-07 — 표는 그대로 상품 없이).
 */
export function buildTrend(rows: Classified[], range: Range, gran: Granularity, division?: Division, opts: { products?: boolean } = {}): Trend {
  const withProducts = !!division || !!opts.products;
  const buckets = bucketsInRange(range, gran);
  const idx = new Map(buckets.map((b, i) => [b, i]));
  const n = buckets.length;
  const groupRows = new Map<string, TrendRow>();
  const groupDiv = new Map<string, Division>();
  const productRows = new Map<string, TrendRow>();
  const productGroup = new Map<string, string>();

  for (const c of rows) {
    if (!inRange(c.row.sale_date, range)) continue;
    if (division && c.division !== division) continue;
    const i = idx.get(bucketOf(c.row.sale_date, gran));
    if (i === undefined) continue;
    const qty = Number(c.row.qty) || 0;
    const supply = Number(c.row.supply) || 0;

    const gk = `${c.division}|${c.group}`;
    const g =
      groupRows.get(gk) ??
      { key: gk, label: c.group, sub: division ? undefined : c.division, qty: Array(n).fill(0), supply: Array(n).fill(0), totalQty: 0, totalSupply: 0, isGroup: true };
    groupDiv.set(gk, c.division);
    g.qty[i] += qty;
    g.supply[i] += supply;
    g.totalQty += qty;
    g.totalSupply += supply;
    groupRows.set(gk, g);

    if (!withProducts) continue;
    const pk = `${gk}|${c.name}`;
    const p = productRows.get(pk) ?? { key: pk, label: c.name, qty: Array(n).fill(0), supply: Array(n).fill(0), totalQty: 0, totalSupply: 0, isGroup: false };
    productGroup.set(pk, gk);
    p.qty[i] += qty;
    p.supply[i] += supply;
    p.totalQty += qty;
    p.totalSupply += supply;
    productRows.set(pk, p);
  }

  const divOrder = (k: string) => DIVISIONS.indexOf(groupDiv.get(k) ?? '기타');
  const groups = Array.from(groupRows.values()).sort((a, b) =>
    division ? b.totalSupply - a.totalSupply : divOrder(a.key) - divOrder(b.key) || b.totalSupply - a.totalSupply,
  );
  const out: TrendRow[] = [];
  for (const g of groups) {
    out.push(g);
    if (!withProducts) continue;
    const ps = Array.from(productRows.values()).filter((p) => productGroup.get(p.key) === g.key).sort((a, b) => b.totalQty - a.totalQty);
    out.push(...ps);
  }
  return { gran, buckets, rows: out };
}

/** 증감률(%) — 직전 기간이 0이면 null. */
export const changePct = (now: number, prev: number): number | null => (prev === 0 ? null : ((now - prev) / prev) * 100);

// ---------- 그래프용(2026-12-07 대표 지시: 모든 숫자를 그래프로) ----------

/** 색이 순위가 아니라 항목을 따라가도록 쓰는 고정 순서 — 기간이 바뀌어도 같은 상품군은 같은 색. */
const GROUP_ORDER: Record<Division, string[]> = {
  음료: ['커피', '과일음료', '차'],
  브런치: ['브런치바', '스프/시리얼/요거트'],
  베이커리: [...BAKERY_GROUPS.map((g) => g.group), '기타 베이커리'],
  기타: [],
};

/** 상품군 키('대분류|상품군')를 고정 순서로 정렬 — 목록에 없는 것은 이름순으로 뒤에. */
export function stableGroupKeys(keys: string[]): string[] {
  const rank = (k: string) => {
    const [d, g] = k.split('|') as [Division, string];
    const i = GROUP_ORDER[d]?.indexOf(g) ?? -1;
    return DIVISIONS.indexOf(d) * 100 + (i < 0 ? 99 : i);
  };
  return [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'ko'));
}

export type DailyPoint = { date: string; qty: number; supply: number };

/** 기간 안의 날짜별 합계 — 판매 없는 날(휴무)도 0으로 채운다. */
export function buildDaily(rows: Classified[], range: Range, division?: Division): DailyPoint[] {
  const map = new Map<string, DailyPoint>();
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) map.set(d, { date: d, qty: 0, supply: 0 });
  for (const c of rows) {
    const p = map.get(c.row.sale_date);
    if (!p || (division && c.division !== division)) continue;
    p.qty += Number(c.row.qty) || 0;
    p.supply += Number(c.row.supply) || 0;
  }
  return Array.from(map.values());
}

/**
 * 고른 기간에 일부만 걸친 추이 칸(첫·끝 주/월) 표시 — 그래프에서 그 칸으로 가는 선을 점선으로 그려
 * '며칠치뿐이라 낮은 것'을 '급락'으로 오해하지 않게 한다(2026-12-07).
 */
export function partialBuckets(buckets: string[], range: Range, gran: Granularity): boolean[] {
  return buckets.map((b) => {
    if (gran === 'day') return false;
    const start = gran === 'week' ? b : `${b}-01`;
    const end = gran === 'week' ? addDays(b, 6) : addDays(addDays(`${b}-28`, 4).slice(0, 8) + '01', -1);
    return start < range.from || end > range.to;
  });
}

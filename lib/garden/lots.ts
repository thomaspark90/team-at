import type { BrewType, DripRecipe, PurchaseRecord, StoreId } from '@/lib/types';
import { normalize } from '@/lib/pricing';
import { storeOfRecipe, brewTypeOfRecipe } from '@/lib/garden/recipe-store';

// 발주분(로트) — 같은 원두를 다른 날 다시 발주하면 따로 센다 (2026-11-29 대표 결정).
// 예전엔 원두 이름 하나에 발주가 전부 합쳐져, 재발주하면 판매 중인 줄의 로스팅일 · D+ 가 새 발주 것으로 바뀌었다.
// 이제 재발주분은 자기 키(원두 키 + '@' + 발주일)를 갖는다 — 레시피 · 대기 · 품절 · 재고 · 추출 평가가 모두 이 키에 붙으므로
// 발주분마다 따로 움직인다. 첫 발주(와 이 기능 이전 기록)는 lot 이 없고 키가 원두 키 그대로라 기존 데이터는 손대지 않는다.
// 영문명 확정 · 원두카드 · 판매가는 원두 이름 기준으로 그대로 이어받는다(발주분 키를 쓰지 않는다).

export const LOT_SEP = '@';
const LOT_RE = /^\d{4}-\d{2}-\d{2}(-\d+)?$/;

type LotOf = Pick<PurchaseRecord, 'bean' | 'lot'>;

/** 발주 기록 → 레시피 · 원두 메타와 잇는 키. 재발주분이면 발주분 키, 아니면 원두 키 */
export const beanKeyOf = (p: LotOf) => (p.lot ? `${normalize(p.bean)}${LOT_SEP}${p.lot}` : normalize(p.bean));

/** 발주분 키 → 그 발주분의 최신 발주 기록 — 장부 줄과 펼침 블록이 같은 기록을 보게 한다 */
export function latestByLot(purchases: PurchaseRecord[]): Map<string, PurchaseRecord> {
  const m = new Map<string, PurchaseRecord>();
  for (const r of purchases) {
    const k = beanKeyOf(r);
    const cur = m.get(k);
    if (!cur || r.createdAt.localeCompare(cur.createdAt) > 0) m.set(k, r);
  }
  return m;
}

/** 발주분 키 → 원두 키(발주분 표시를 뗀 것). 원두 키는 그대로 */
export const baseBeanKey = (key: string) => {
  const i = key.lastIndexOf(LOT_SEP);
  return i > 0 && LOT_RE.test(key.slice(i + 1)) ? key.slice(0, i) : key;
};

const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
const orderDay = (p: Pick<PurchaseRecord, 'orderDate' | 'createdAt'>) => p.orderDate ?? kstDay(p.createdAt);

/**
 * 새 발주 기록의 lot — 같은 원두의 앞선 발주(others)와 비교해 정한다.
 * - 앞선 발주가 없으면 lot 없음(첫 발주)
 * - 발주일이 같은 발주가 있으면 그 발주분에 합친다(같은 날 500g · 1kg 두 건 등)
 * - 발주일이 다르면 새 발주분 — lot = 발주일(YYYY-MM-DD). 이미 쓰인 값이면 -2, -3…
 */
export function lotForNewPurchase(
  others: Pick<PurchaseRecord, 'bean' | 'lot' | 'orderDate' | 'createdAt'>[],
  rec: Pick<PurchaseRecord, 'bean' | 'orderDate' | 'createdAt'>
): string | undefined {
  const base = normalize(rec.bean);
  const same = others.filter((o) => normalize(o.bean) === base);
  if (same.length === 0) return undefined;
  const day = orderDay(rec);
  const sameDay = same.find((o) => orderDay(o) === day);
  if (sameDay) return sameDay.lot;
  const used = new Set(same.map((o) => o.lot).filter(Boolean));
  let lot = day;
  for (let n = 2; used.has(lot); n++) lot = `${day}-${n}`;
  return lot;
}

const md = (ymd: string) => `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`;

/** 이름 뒤 접미사 — 봉투에 찍힌 로스팅일(「11.10」), 수령 전이면 발주일(「발주 11.27」) */
export function lotSuffix(p: Pick<PurchaseRecord, 'roastDate' | 'orderDate' | 'createdAt'> | undefined | null): string {
  if (!p) return '';
  if (p.roastDate) return md(p.roastDate);
  const d = p.orderDate ?? (p.createdAt ? kstDay(p.createdAt) : '');
  return d ? `발주 ${md(d)}` : '';
}

/**
 * 같은 원두가 두 줄 이상 함께 보일 때만 접미사를 붙인 이름을 만든다 — 한 줄뿐이면 이름 그대로.
 * keys: 지금 함께 보이는 줄들의 키. 돌려주는 함수에 (키, 이름, 그 줄의 발주 정보)를 넣는다.
 */
export function lotLabeler(keys: string[]) {
  const count = new Map<string, number>();
  for (const k of keys) count.set(baseBeanKey(k), (count.get(baseBeanKey(k)) ?? 0) + 1);
  return (key: string, bean: string, p: Parameters<typeof lotSuffix>[0]) => {
    if ((count.get(baseBeanKey(key)) ?? 0) < 2) return bean;
    const s = lotSuffix(p);
    return s ? `${bean} · ${s}` : bean;
  };
}

/**
 * 이전 발주분의 레시피 — 재발주분의 '레시피 설정' 시작값으로 쓴다(같은 원두 · 같은 타입, 다른 발주분 중 가장 최근에 고친 것).
 * 그 지점 레시피가 우선, 판교에 없으면 양재천 레시피(fallback: true — 분쇄도는 호출 쪽에서 판교 다이얼로 환산).
 */
export function previousLotRecipe(
  recipes: DripRecipe[],
  beanKey: string,
  brewType: BrewType,
  store: StoreId
): { recipe: DripRecipe; fallback: boolean } | null {
  const base = baseBeanKey(beanKey);
  const cands = recipes.filter(
    (r) => r.beanKey !== beanKey && baseBeanKey(r.beanKey) === base && brewTypeOfRecipe(r) === brewType
  );
  const latest = (xs: DripRecipe[]) => xs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const own = latest(cands.filter((r) => storeOfRecipe(r) === store));
  if (own) return { recipe: own, fallback: false };
  if (store !== 'pangyo') return null;
  const yj = latest(cands.filter((r) => storeOfRecipe(r) === 'yangjae'));
  return yj ? { recipe: yj, fallback: true } : null;
}

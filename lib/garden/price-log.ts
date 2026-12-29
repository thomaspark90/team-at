import type { PriceChange, PurchaseRecord } from '@/lib/types';

// 판매가 변경 기록 (2026-12-17 대표 요청) — 누가 · 언제 · 얼마에서 얼마로 바꿨는지.
// 양재천 책정가는 발주 기록 안(priceLog)에, 판교 산식표 차액은 산식표 저장 파일 안(log)에 최신순으로 쌓는다.
// 이 기능 이전의 변경은 활동 로그(finance.activity_logs)에만 있다. 금액은 모두 VAT 포함 소비자가(원).

export interface PriceActor {
  email: string;
  name: string; // 변경 당시 표시 이름 — 나중에 이름이 바뀌거나 퇴사해도 기록은 그대로 남는다
}

/** 대표 계정의 표시 이름 — 변경 기록에서는 '대표' 대신 이름으로(2026-12-17 대표 지시) */
export const OWNER_LABEL = '연재님';

/** 기록에 보일 이름 — 지시 전에 '대표'로 저장된 기록도 같은 이름으로 보여준다 */
export const changerName = (byName: string): string => (byName === '대표' ? OWNER_LABEL : byName || '이름 없음');

/** 변경 한 줄을 맨 앞에 붙인 새 목록 — 금액이 그대로면 기록하지 않는다 */
export function withPriceChange(
  log: PriceChange[] | undefined,
  from: number | null,
  to: number | null,
  actor: PriceActor,
  at: string,
): PriceChange[] | undefined {
  if ((from ?? null) === (to ?? null)) return log;
  return [{ at, by: actor.email, byName: actor.name, from: from ?? null, to: to ?? null }, ...(log ?? [])];
}

/** 같은 날 재저장으로 대체되는 발주 기록들의 변경 기록을 새 기록으로 합친다(최신순) */
export function mergePriceLogs(records: Pick<PurchaseRecord, 'priceLog'>[]): PriceChange[] | undefined {
  const all = records.flatMap((r) => r.priceLog ?? []).sort((a, b) => b.at.localeCompare(a.at));
  return all.length > 0 ? all : undefined;
}

const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;

/** '7,000원 → 7,500원' · '7,000원 책정'(첫 책정) · '7,000원 → 책정 해제' */
export const priceChangeText = (c: Pick<PriceChange, 'from' | 'to'>): string =>
  c.from == null ? (c.to == null ? '책정 해제' : `${won(c.to)} 책정`) : `${won(c.from)} → ${c.to == null ? '책정 해제' : won(c.to)}`;

/** 판교 산식표 차액 변경 한 줄 — price 는 양재천 기준가 행, from · to 는 차액(원, 0 이하) */
export interface OffsetChange {
  at: string;
  by: string;
  byName: string;
  price: number;
  from: number;
  to: number;
}

/** '양재천 8,000원 행 · 판교 7,500원 → 7,000원' — 차액이 아니라 실제 판교 판매가로 적는다 */
export const offsetChangeText = (c: Pick<OffsetChange, 'price' | 'from' | 'to'>): string =>
  `양재천 ${won(c.price)} 행 · 판교 ${won(c.price + c.from)} → ${won(c.price + c.to)}`;

/** 변경 시각 — 한국 시간 'YY.MM.DD HH:mm' */
export function changeTime(iso: string): string {
  const k = new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString();
  return `${k.slice(2, 10).replace(/-/g, '.')} ${k.slice(11, 16)}`;
}

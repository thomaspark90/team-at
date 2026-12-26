import type { PurchaseRecord, StoreId } from '@/lib/types';
import { RECEIVE_FLOW_FROM } from '@/lib/garden/receive';

// 원두카드 요청 현황 (2026-12-26 대표 지시) — 발주 건마다 '원두카드 요청이 디자이너에게 갔는지'를 한 줄로 보여 준다.
// 요청 메일은 수령한 사람이 [원두카드 요청하기]를 누를 때만 나가므로(card-request API), 수령을 건너뛴 원두는
// 요청도 안 간 채 남는다 — 그 원두가 어느 단계에서 멈췄는지 디자이너 · 대표 · 지점 매니저가 같이 보게 한다.
// 여기는 순수 판정만. 이름 붙이기(이메일 → 명부 이름)와 조회는 app/api/purchases/card-status.

export type CardStage =
  | 'notReceived' // 앱에서 수령을 아직 안 함 — 요청이 나갈 수 없다
  | 'needEn' // 수령은 했지만 영문명 미확정 — 요청 버튼이 막혀 있다
  | 'ready' // 영문명까지 확정, [원두카드 요청하기]만 남음
  | 'requested' // 요청 메일이 나감 — 디자이너 제작 중
  | 'done' // 디자이너가 인쇄 완료 표시
  | 'skipped' // '요청 안 함'(기존 카드 사용)으로 닫음
  | 'internal' // 내부 소진용 · 선물 — 카드를 만들지 않는다
  | 'legacy'; // 요청 절차 도입(RECEIVE_FLOW_FROM) 전 발주 — 앱 밖에서 처리됐을 수 있다

/** 화면 묶음 — 위에서부터 이 순서로 보여 준다 */
export type CardGroup = 'todo' | 'requested' | 'done' | 'none';
export const CARD_GROUP_OF: Record<CardStage, CardGroup> = {
  notReceived: 'todo',
  needEn: 'todo',
  ready: 'todo',
  requested: 'requested',
  done: 'done',
  skipped: 'none',
  internal: 'none',
  legacy: 'none',
};

export interface CardStatusRow {
  id: string;
  bean: string;
  beanEn: string | null; // 확정된 영문명만(임시 표기는 내보내지 않는다)
  store: StoreId | null;
  orderDate: string; // YYYY-MM-DD (KST)
  roastDate: string | null;
  stage: CardStage;
  requestedAt: string | null; // 요청 메일이 나간 시각(ISO). '요청 안 함'으로 닫은 경우는 닫은 시각
  requestedBy: string | null; // 이메일 — API 가 이름으로 바꿔 내보낸다
  doneAt: string | null;
  doneBy: string | null;
}

const kstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 10);

type Rec = Pick<
  PurchaseRecord,
  'id' | 'bean' | 'beanEn' | 'beanEnConfirmed' | 'store' | 'orderDate' | 'createdAt' | 'roastDate' | 'cardRequested' | 'cardDone' | 'gift' | 'internal'
>;

export function cardStage(p: Rec): CardStage {
  if (p.cardDone) return 'done';
  if (p.cardRequested) return p.cardRequested.note ? 'skipped' : 'requested';
  if (p.gift || p.internal) return 'internal';
  if (kstDay(p.createdAt) < RECEIVE_FLOW_FROM) return 'legacy';
  if (p.beanEnConfirmed && p.beanEn?.trim()) return 'ready';
  return p.roastDate ? 'needEn' : 'notReceived';
}

export function cardStatusRow(p: Rec): CardStatusRow {
  const stage = cardStage(p);
  return {
    id: p.id,
    bean: p.bean,
    beanEn: p.beanEnConfirmed && p.beanEn?.trim() ? p.beanEn.trim() : null,
    store: p.store ?? null,
    orderDate: p.orderDate ?? kstDay(p.createdAt),
    roastDate: p.roastDate ?? null,
    stage,
    requestedAt: p.cardRequested?.at ?? null,
    requestedBy: p.cardRequested?.by ?? null,
    doneAt: p.cardDone?.at ?? null,
    doneBy: p.cardDone?.by ?? null,
  };
}

/** 최근 발주가 위로 */
export function cardStatusRows(records: Rec[]): CardStatusRow[] {
  return records.map(cardStatusRow).sort((a, b) => b.orderDate.localeCompare(a.orderDate) || a.bean.localeCompare(b.bean));
}

/** 기준 시각까지 지난 날 수(KST 날짜 기준) — '요청 후 10일째' 표시용 */
export function daysSince(iso: string, now: Date = new Date()): number {
  const a = Date.parse(`${kstDay(iso)}T00:00:00Z`);
  const b = Date.parse(`${kstDay(now.toISOString())}T00:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

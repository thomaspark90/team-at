// 세일즈 탭 URL 상태 — 지점·기간·대분류·추이 단위를 쿼리로 실어 나른다(서버 컴포넌트끼리 문자열 href 만 주고받게).
import type { Granularity } from '@/lib/garden/menu-sales';
import { DIVISIONS, type Division } from '@/lib/garden/sales-report';

export const SALES_REPORT_PATH = '/garden/sales-report';

export type SalesStore = 'yangjae' | 'pangyo' | 'all';
export type TrendGran = Granularity;

export type SalesQuery = {
  store: SalesStore;
  from: string;
  to: string;
  div?: Division; // 없으면 전체
  gran: TrendGran;
  /** 추이 그래프만의 기간 — 없으면 위에서 고른 기간을 따른다 */
  tfrom?: string;
  tto?: string;
};

export const parseStore = (s: string | undefined): SalesStore => (s === 'pangyo' || s === 'all' ? s : 'yangjae');
export const parseDivision = (s: string | undefined): Division | undefined =>
  DIVISIONS.includes(s as Division) ? (s as Division) : undefined;
export const parseGran = (s: string | undefined): TrendGran | undefined => (s === 'day' || s === 'week' || s === 'month' ? s : undefined);

/** 지금 상태에서 일부만 바꾼 링크. 기본값(양재천·전체)은 쿼리에서 뺀다. */
export function salesHref(q: SalesQuery, patch: Partial<SalesQuery> = {}): string {
  const n = { ...q, ...patch };
  const p = new URLSearchParams();
  if (n.store !== 'yangjae') p.set('store', n.store);
  p.set('from', n.from);
  p.set('to', n.to);
  if (n.div) p.set('div', n.div);
  p.set('gran', n.gran);
  if (n.tfrom && n.tto) {
    p.set('tfrom', n.tfrom);
    p.set('tto', n.tto);
  }
  return `${SALES_REPORT_PATH}?${p.toString()}`;
}

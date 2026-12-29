import { addDays } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { weekStartOf } from './time';

// 달 단위 스케줄 확정(2026-12-29 대표 지시) — 순수 계산.
//  · 확정 담당(finance.schedule_confirmers)의 홈 「업무」에 지점마다 「N월 스케줄」 한 줄이 뜬다.
//    「초안 확정하기」 = 직원에게는 아직 안 보이고 운영진 · 대표의 홈에 검토 대기로 뜬다.
//    「확정하기」     = 그 달의 주를 모두 배포한다(직원 화면 · 링크에 보인다). 운영진 · 대표 누구나 누를 수 있다.
//  · 주(월~일)가 어느 달인지는 그 주 목요일로 정한다 — 날이 더 많은 달. 그래서 한 주는 한 달에만 든다.
//  · 이미 시작한 주(월요일이 오늘이거나 그 앞)는 건드리지 않는다(2026-12-29 대표 지시 — 거의 끝난 주는 넘긴다). 지난 주를 뒤늦게 배포하면 계획이 실제 근무로 잡히기도 한다.
//    시작한 주를 공개하려면 근무표의 주 「배포」 버튼을 쓴다.
//  · 버튼의 달 = 이번 달부터 차례로 보아, 배포 안 된 주가 남은 첫 달. 그 달을 확정하면 다음 달로 넘어간다.

export const MONTHS_AHEAD = 2; // 이번 달 + 2달까지만 본다

export const monthOfWeek = (weekStart: string): string => addDays(weekStart, 3).slice(0, 7);

export const nextMonth = (month: string, n = 1): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** 그 달에 드는 주(월요일 날짜) — 목요일이 그 달인 주 */
export function weeksOfMonth(month: string): string[] {
  const out: string[] = [];
  for (let w = weekStartOf(`${month}-01`); monthOfWeek(w) <= month; w = addDays(w, 7)) if (monthOfWeek(w) === month) out.push(w);
  return out;
}

/** 확정할 때 배포할 주 — 아직 배포 안 됐고 시작하지 않은 주 */
export const pendingWeeks = (month: string, published: Set<string>, today: string): string[] =>
  weeksOfMonth(month).filter((w) => !published.has(w) && w > today);

/** 버튼에 올릴 달 — 없으면 null(앞으로 두 달까지 모두 배포됨) */
export function targetMonth(published: Set<string>, today: string): string | null {
  const cur = today.slice(0, 7);
  for (let i = 0; i <= MONTHS_AHEAD; i++) {
    const m = nextMonth(cur, i);
    if (pendingWeeks(m, published, today).length) return m;
  }
  return null;
}

export const monthLabel = (month: string): string => `${Number(month.slice(5))}월`;

export interface MonthConfirmItem {
  store: StoreId;
  month: string;
  status: 'open' | 'draft'; // open = 아직 아무것도 안 누름
  draftedAt: string | null;
  draftedBy: string | null; // 이름
  weeks: string[]; // 확정하면 배포될 주
  shiftCount: number; // 그 주들에 적힌 계획 근무 수 — 0 이면 확정할 것이 없다
}
export interface MonthConfirmData {
  confirmer: boolean; // 확정 담당 — 「초안 확정하기」 버튼이 보인다
  editor: boolean; // 운영진 · 대표 — 「확정하기」를 누를 수 있다
  focusHome: boolean; // 홈 「업무」에 스케줄 확정만 둔다
  items: MonthConfirmItem[];
}
export const EMPTY_MONTH_CONFIRM: MonthConfirmData = { confirmer: false, editor: false, focusHome: false, items: [] };

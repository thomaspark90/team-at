import { isPastDeadline } from './logic';

// 체크리스트 알림 판정(순수, 2026-12-15) — 언제 무엇을 보낼지만 정한다. 보내기는 alert-run.ts.
//   before : 체크 기한 30분 전부터 기한까지, 제출하지 않은 조가 있으면 한 번
//   missed : 기한이 지난 뒤, 제출하지 않은 조가 있으면 한 번. 기한이 자정인 날과 그날 못 보낸 날은 다음 날 아침에
// 같은 지점 · 날짜 · 종류는 한 번만 보낸다(finance.checklist_alerts).

export type AlertKind = 'before' | 'missed';
export const LEAD_MIN = 30;
/** 어제 미제출을 보내는 시간대 — 밤중에 울리지 않게 */
export const MORNING = { from: '08:00', to: '12:00' };

const toMin = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** 오늘 이 지점에 지금 보낼 종류. 기한이 없으면(자정) 오늘은 보내지 않는다. */
export function alertForToday(limit: string | null, today: string, hm: string): AlertKind | null {
  if (!limit) return null;
  if (isPastDeadline(limit, today, today, hm)) return 'missed';
  return toMin(limit) - toMin(hm) <= LEAD_MIN ? 'before' : null;
}

export const isMorning = (hm: string): boolean => hm >= MORNING.from && hm < MORNING.to;

export interface PendingShift {
  name: string;
  done: number;
  total: number;
}
export const alertText = (kind: AlertKind, storeLabel: string, limit: string | null, shifts: PendingShift[], yesterday = false): { title: string; body: string } => ({
  title: kind === 'before' ? `${storeLabel} 체크리스트 · 기한 ${limit}` : `${storeLabel} 체크리스트 ${yesterday ? '어제 ' : ''}미제출`,
  body: shifts.map((s) => `${s.name} ${s.total - s.done > 0 ? `${s.total - s.done}개 남음` : '다 했지만 제출 전'} (${s.done}/${s.total})`).join(' · '),
});

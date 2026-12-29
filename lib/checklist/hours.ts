import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoreId } from '@/lib/types';
import { CLOSED_WEEKDAYS, isDueTime, NO_DEADLINES, type ClosedDays, type Deadlines } from './logic';

// 운영시간(2026-12-15) — 지점 · 요일별(finance.store_hours). 정기 휴무와 체크 기한의 기본값이 여기서 나온다.

export interface DayHours {
  closed: boolean;
  prep: string | null; // 오픈 준비 시작
  open: string | null; // 영업 시작
  close: string | null; // 영업 종료
  wrap: string | null; // 마감 종료
}
export type StoreHours = Record<StoreId, (DayHours | null)[]>; // 요일(0=일)별. null = 아직 안 적음

/** 마감 종료부터 체크 기한까지 */
export const GRACE_MIN = 30;

/** 체크 기한의 기본값 = 마감 종료 30분 뒤. 휴무거나 자정을 넘으면 null(자정까지) */
export function autoDeadline(h: DayHours | null): string | null {
  if (!h || h.closed || !h.wrap) return null;
  const m = Number(h.wrap.slice(0, 2)) * 60 + Number(h.wrap.slice(3, 5)) + GRACE_MIN;
  return m >= 1440 ? null : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 요일별 기한 — 손으로 정한 값이 먼저, 없으면 운영시간에서 */
export const mergeDeadlines = (manual: (string | null)[], hours: (DayHours | null)[]): (string | null)[] => manual.map((t, d) => t ?? autoDeadline(hours[d] ?? null));

/** 정기 휴무 요일 — 적지 않은 요일은 예전 값(CLOSED_WEEKDAYS) */
export const closedDaysOf = (hours: StoreHours): ClosedDays => {
  const of = (s: StoreId) => hours[s].flatMap((h, d) => ((h ? h.closed : CLOSED_WEEKDAYS[s].includes(d)) ? [d] : []));
  return { pangyo: of('pangyo'), yangjae: of('yangjae') };
};

/** 운영시간은 10분 단위 그대로(store_hours 제약) — 업무 시각만 5분 단위다(2026-12-16) */
const isHourTime = (v: unknown): v is string => isDueTime(v) && v.endsWith('0');

/** 화면 · API 입력 → 저장값. 잘못되면 문구. */
export function parseHours(b: Record<string, unknown>): DayHours | string {
  if (b.closed === true) return { closed: true, prep: null, open: null, close: null, wrap: null };
  const { prep, open, close, wrap } = b;
  if (!isHourTime(prep) || !isHourTime(open) || !isHourTime(close) || !isHourTime(wrap)) return '네 시각을 모두 골라 주세요.';
  if (!(prep <= open && open < close && close <= wrap)) return '오픈 준비, 영업 시작, 영업 종료, 마감 종료 순서가 맞는지 봐 주세요.';
  return { closed: false, prep, open, close, wrap };
}

export async function loadHours(svc: SupabaseClient): Promise<StoreHours> {
  const { data, error } = await svc.from('store_hours').select('store, weekday, closed, prep_time, open_time, close_time, wrap_time');
  if (error) throw new Error(error.message);
  const out: StoreHours = { pangyo: Array(7).fill(null), yangjae: Array(7).fill(null) };
  for (const r of data ?? []) if (out[r.store as StoreId]) out[r.store as StoreId][r.weekday] = { closed: r.closed, prep: r.prep_time, open: r.open_time, close: r.close_time, wrap: r.wrap_time };
  return out;
}

/** 손으로 정한 기한만(finance.checklist_deadlines) */
export async function loadManualDeadlines(svc: SupabaseClient): Promise<Deadlines> {
  const { data, error } = await svc.from('checklist_deadlines').select('store, weekday, close_time');
  if (error) throw new Error(error.message);
  const out = NO_DEADLINES();
  for (const r of data ?? []) if (out[r.store as StoreId]) out[r.store as StoreId][r.weekday] = r.close_time;
  return out;
}

export interface StoreRules {
  hours: StoreHours;
  closed: ClosedDays;
  manual: Deadlines;
  deadlines: Deadlines; // 실제로 적용되는 기한
}
/** 휴무 · 기한을 한 번에 */
export async function loadRules(svc: SupabaseClient): Promise<StoreRules> {
  const [hours, manual] = await Promise.all([loadHours(svc), loadManualDeadlines(svc)]);
  return {
    hours,
    closed: closedDaysOf(hours),
    manual,
    deadlines: { pangyo: mergeDeadlines(manual.pangyo, hours.pangyo), yangjae: mergeDeadlines(manual.yangjae, hours.yangjae) },
  };
}

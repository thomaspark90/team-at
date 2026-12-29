import { isKrHoliday } from '@/lib/garden/krHolidays';
import type { StoreId } from '@/lib/types';

// 주말처럼 운영하는 날과 지점 운영시간(2026-12-29 대표 지시) — 근무표 시간 막대가 평일과 주말 · 공휴일을 구분해 보여 주는 데 쓴다.
// 조 시각(lib/schedule/crews)도 같은 기준으로 주말 조를 고른다 — 양재천 금요일은 주말 조 시각. 순수 함수.

export type DayKind = 'weekend' | 'holiday' | 'friday';
export const DAY_KIND_LABEL: Record<DayKind, string> = { weekend: '주말', holiday: '공휴일', friday: '연장' };

// 금요일도 주말처럼 길게 운영하는 지점(2026-12-29 대표 확인)
const LONG_FRIDAY: StoreId[] = ['yangjae'];

/**
 * 주말처럼 운영하는 날이면 그 종류, 평일이면 null. 토 · 일 · 공휴일은 모든 지점, 금요일은 LONG_FRIDAY 지점만(store 를 줄 때).
 * 공휴일이 다른 날과 겹치면 공휴일. 공휴일 목록은 lib/garden/krHolidays
 */
export function dayKind(date: string, store?: StoreId): DayKind | null {
  if (isKrHoliday(date)) return 'holiday';
  const dow = new Date(date + 'T00:00:00Z').getUTCDay();
  if (dow === 0 || dow === 6) return 'weekend';
  return dow === 5 && store && LONG_FRIDAY.includes(store) ? 'friday' : null;
}

/**
 * 지점 운영시간(2026-12-29 대표 확인) — [여는 시, 닫는 시], 30분은 .5. 정해 두지 않은 지점 · 날은 null(화면에 닫은 시간을 표시하지 않는다).
 * 양재천: 평일 8–18:30 / 금 · 주말 · 공휴일 7–21:30. 판교: 평일 8–18, 주말 · 공휴일은 미정.
 * 근무는 운영시간 앞뒤로 더 길다(양재천 평일 오픈 7시 출근 · 마감 19시 퇴근).
 */
const STORE_HOURS: Partial<Record<StoreId, { weekday?: [number, number]; long?: [number, number] }>> = {
  yangjae: { weekday: [8, 18.5], long: [7, 21.5] },
  pangyo: { weekday: [8, 18] },
};
export function storeHours(store: StoreId, date: string): [number, number] | null {
  const h = STORE_HOURS[store];
  return (dayKind(date, store) ? h?.long : h?.weekday) ?? null;
}

/** 7 → '7', 21.5 → '21:30' */
export const fmtHour = (h: number): string => (Number.isInteger(h) ? `${h}` : `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`);

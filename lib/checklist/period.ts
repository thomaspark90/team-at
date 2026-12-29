import { addDays } from '@/lib/teaching/kst';
import { weekStartOf } from '@/lib/schedule/time';
import type { StoreId } from '@/lib/types';
import { isMonthWeek, itemsDue, weekdayOf } from './logic';
import type { ChecklistItem, ShiftType } from './types';

// 주간 · 월간 업무의 규칙(순수, 2026-12-16) — 요일(월간은 몇째 요일)과 조를 정하면 그날 그 조 체크리스트에 뜬다.
// 정한 날에 못 하면 그 주 · 그 달 안에 조와 상관없이 누구나 할 수 있고, 미리 해도 된다. 화면·DB 를 모른다.

export type Period = 'week' | 'month';
export const isPeriod = (v: unknown): v is Period => v === 'week' || v === 'month';
export const FREQUENCY: Record<Period, 'weekly' | 'monthly'> = { week: 'weekly', month: 'monthly' };
export const PERIOD_LABEL: Record<Period, string> = { week: '주간', month: '월간' };
export const periodOf = (i: Pick<ChecklistItem, 'frequency'>): Period | null => (i.frequency === 'weekly' ? 'week' : i.frequency === 'monthly' ? 'month' : null);

/** 하단 「오늘 · 주간 · 월간」을 여는 지점 — 판교부터 */
export const PERIOD_STORES: StoreId[] = ['pangyo'];
export const hasPeriod = (store: unknown): boolean => PERIOD_STORES.includes(store as StoreId);

export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // 월요일부터
export const MONTH_WEEKS = ['첫째', '둘째', '셋째', '넷째', '마지막']; // month_week 1~5

export interface PeriodCheck {
  id: number;
  source: 'run' | 'late'; // run = 그날 체크리스트의 체크, late = 나중에 한 기록
  byName: string;
  doneAt: string;
  doneOn: string; // KST 날짜
  hasPhoto: boolean;
  photoExpired: boolean;
  clearable: boolean; // 지금 이 사람이 되돌릴 수 있는가
  pending?: boolean; // 저장 중(화면 전용)
}
export interface PeriodTask {
  key: string; // 업무 + 하기로 한 날
  itemId: number;
  due: string;
  label: string;
  detail: string;
  photoRequired: boolean;
  shiftType: ShiftType;
  shiftName: string;
  dueTime: string | null;
  check: PeriodCheck | null;
}
export interface PeriodList {
  period: Period;
  start: string;
  end: string;
  tasks: PeriodTask[]; // 날짜 · 조 · 시각 순
}
export interface PeriodData {
  store: StoreId;
  today: string;
  canCheck: boolean;
  editor: boolean;
  canManage: boolean;
  week: PeriodList;
  month: PeriodList;
}

export const taskKey = (itemId: number, due: string): string => `${itemId}:${due}`;

/** 이 날짜가 든 주(월~일) · 달의 첫날과 끝날 */
export function periodRange(period: Period, date: string): { start: string; end: string } {
  if (period === 'week') {
    const start = weekStartOf(date);
    return { start, end: addDays(start, 6) };
  }
  const start = `${date.slice(0, 7)}-01`;
  return { start, end: addDays(`${addDays(start, 31).slice(0, 7)}-01`, -1) };
}

/** 첫날부터 끝날까지 */
export function datesOf({ start, end }: { start: string; end: string }): string[] {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** 정한 날이 지났는데 아직 안 한 업무 */
export const isLate = (t: Pick<PeriodTask, 'check' | 'due'>, today: string): boolean => !t.check && t.due < today;

/** 오늘부터 돌아오는 날 n개 — 고른 요일이 실제로 언제인지 보여 준다. 「마지막」은 넷째 주에 끝나는 달에도 빠지지 않는다 */
export function upcoming(period: Period, weekday: number, monthWeek: number, today: string, n = 3): string[] {
  const out: string[] = [];
  for (let d = today; out.length < n; d = addDays(d, 1)) {
    if (weekdayOf(d) === weekday && (period === 'week' || isMonthWeek(d, monthWeek))) out.push(d);
  }
  return out;
}

export interface DayRun {
  date: string;
  shiftType: ShiftType;
  submitted: boolean;
  snapshot: ChecklistItem[] | null;
}

/**
 * 이번 주 · 이번 달에 하기로 한 업무와 날짜. 지난 날은 그날 고정된 목록(snapshot)을 따른다 — 업무를 새로 넣거나 요일을 바꿔도 지난 요일이 「못 함」이 되지 않는다.
 * items 는 지금 쓰는 업무(지운 조 제외), frozenThrough 는 목록을 고정한 마지막 날, start 는 그 지점 운영 시작일.
 */
export function occurrences(o: {
  period: Period;
  today: string;
  items: ChecklistItem[];
  runs: DayRun[];
  frozenThrough: string;
  start: string;
  isClosed: (ymd: string) => boolean;
}): { item: ChecklistItem; due: string }[] {
  const shifts = Array.from(new Set([...o.items.map((i) => i.shiftType), ...o.runs.map((r) => r.shiftType)]));
  const out: { item: ChecklistItem; due: string }[] = [];
  for (const due of datesOf(periodRange(o.period, o.today))) {
    for (const shiftType of shifts) {
      const run = o.runs.find((r) => r.date === due && r.shiftType === shiftType);
      const fixed = run && (run.submitted || due < o.today) ? run.snapshot : null;
      const none = o.isClosed(due) || (due < o.today && (due < o.start || (!run && due <= o.frozenThrough)));
      const list = fixed ?? (none ? [] : itemsDue(o.items.filter((i) => i.shiftType === shiftType), due));
      for (const item of list) if (periodOf(item) === o.period) out.push({ item, due });
    }
  }
  return out;
}

/** 지난 날에 안 한 업무 중 이제 할 필요 없는 것을 뺀다 — 지웠거나 보관했거나, 요일을 옮겨 이번 기간에 다시 돌아오는 업무 */
export function dropStale<T extends { itemId: number; due: string; check: unknown }>(tasks: T[], today: string, live: ReadonlySet<number>): T[] {
  const coming = new Set(tasks.filter((t) => t.due >= today).map((t) => t.itemId));
  return tasks.filter((t) => t.check || t.due >= today || (live.has(t.itemId) && !coming.has(t.itemId)));
}

/** 체크를 되돌릴 수 있는가 — 오늘 한 것만. 지난 날의 기록은 운영진만 */
export const canClear = (check: Pick<PeriodCheck, 'doneOn'>, today: string, editor: boolean): boolean => editor || check.doneOn === today;

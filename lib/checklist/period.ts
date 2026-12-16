import { addDays } from '@/lib/teaching/kst';
import { weekStartOf } from '@/lib/schedule/time';
import type { StoreId } from '@/lib/types';

// 주간 · 월간 업무의 규칙(순수, 2026-12-16) — 그 주(월~일) · 그 달 안에 한 번 하면 된다. 제출 없이 체크하면 바로 완료.
// 요일이 정해진 업무(매주 ○요일)는 여전히 오픈 · 마감 체크리스트(checklist_items.frequency)에 있다. 화면·DB 를 모른다.

export type Period = 'week' | 'month';
export const isPeriod = (v: unknown): v is Period => v === 'week' || v === 'month';

/** 하단 「오늘 · 주간 · 월간」을 여는 지점 — 판교부터 */
export const PERIOD_STORES: StoreId[] = ['pangyo'];
export const hasPeriod = (store: unknown): boolean => PERIOD_STORES.includes(store as StoreId);

export interface PeriodCheck {
  id: number;
  byName: string;
  doneAt: string;
  doneOn: string; // KST 날짜
  hasPhoto: boolean;
  photoExpired: boolean;
}
export interface PeriodTask {
  id: number;
  label: string;
  detail: string;
  photoRequired: boolean;
  sortOrder: number;
  late: boolean; // 지난주(지난달)에 못 한 업무
  check: PeriodCheck | null;
}
export interface PeriodList {
  period: Period;
  start: string;
  end: string;
  daysLeft: number; // 오늘 포함, 휴무일은 뺀다
  tasks: PeriodTask[];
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

/** 이 날짜가 든 주(월~일) · 달의 첫날과 끝날 */
export function periodRange(period: Period, date: string): { start: string; end: string } {
  if (period === 'week') {
    const start = weekStartOf(date);
    return { start, end: addDays(start, 6) };
  }
  const start = `${date.slice(0, 7)}-01`;
  return { start, end: addDays(`${addDays(start, 31).slice(0, 7)}-01`, -1) };
}

/** 바로 앞 주 · 달의 첫날 */
export const previousStart = (period: Period, date: string): string => periodRange(period, addDays(periodRange(period, date).start, -1)).start;

/** 지난 기간에 못 했는가 — 지난 기간이 시작할 때 이미 있던 업무만 */
export const isLate = (createdOn: string, prevStart: string, doneInPrev: boolean): boolean => !doneInPrev && createdOn <= prevStart;

/** 오늘부터 끝날까지 문 여는 날 수 — 오늘을 포함하고 최소 1 */
export function openDaysLeft(today: string, end: string, isClosed: (ymd: string) => boolean): number {
  let n = 0;
  for (let d = today; d <= end; d = addDays(d, 1)) if (!isClosed(d)) n++;
  return Math.max(1, n);
}

/** 화면 순서 — 남은 일은 지난번에 못 한 것부터, 그다음 정한 순서 */
export const openTasks = (tasks: PeriodTask[]): PeriodTask[] =>
  tasks.filter((t) => !t.check).sort((a, b) => Number(b.late) - Number(a.late) || a.sortOrder - b.sortOrder || a.id - b.id);

/** 한 일 — 최근 것부터 */
export const doneTasks = (tasks: PeriodTask[]): PeriodTask[] => tasks.filter((t) => t.check).sort((a, b) => b.check!.doneAt.localeCompare(a.check!.doneAt));

/**
 * 「오늘 하면 좋은 일」 — 아침에 남아 있던 일을 남은 날수로 나눈 만큼. 오늘 무엇이든 하나 하면 그만큼 줄어든다.
 * 마지막 날에는 남은 일 전부.
 */
export function todayShare(list: Pick<PeriodList, 'tasks' | 'daysLeft'>, today: string): { share: PeriodTask[]; rest: PeriodTask[] } {
  const open = openTasks(list.tasks);
  const doneToday = list.tasks.filter((t) => t.check?.doneOn === today).length;
  const n = Math.max(0, Math.ceil((open.length + doneToday) / list.daysLeft) - doneToday);
  return { share: open.slice(0, n), rest: open.slice(n) };
}

/** 체크를 되돌릴 수 있는가 — 오늘 한 것만. 지난 요일의 기록은 운영진만 */
export const canClear = (check: Pick<PeriodCheck, 'doneOn'>, today: string, editor: boolean): boolean => editor || check.doneOn === today;

/** 입력 정리 — 문구가 돌아오면 오류 */
export function parseTask(b: Record<string, unknown>): { label?: string; detail?: string; photo_required?: boolean } | string {
  const out: { label?: string; detail?: string; photo_required?: boolean } = {};
  if (b.label !== undefined) {
    const label = typeof b.label === 'string' ? b.label.trim() : '';
    if (!label) return '업무를 적어 주세요.';
    if (label.length > 120) return '업무는 120자까지 적을 수 있습니다.';
    out.label = label;
  }
  if (b.detail !== undefined) {
    if (typeof b.detail !== 'string' || b.detail.length > 1000) return '하는 방법은 1,000자까지 적을 수 있습니다.';
    out.detail = b.detail.trim();
  }
  if (b.photoRequired !== undefined) out.photo_required = b.photoRequired === true;
  return out;
}

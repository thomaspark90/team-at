import { effectiveActual } from '@/lib/schedule/time';
import type { Shift } from '@/lib/schedule/types';
import type { StoreId } from '@/lib/types';
import type { ChecklistItem, CrewRule } from './types';

// 체크리스트 순수 계산 — 누구에게 무엇을 줄지, 제출해도 되는지. 날짜는 KST 'YYYY-MM-DD'.

/** 정기 휴무 요일(0=일) — 이날은 근무자가 있어도(준비 근무 등) 체크리스트를 주지 않는다. */
export type ClosedDays = Record<StoreId, number[]>;
/** 정기 휴무의 예비값 — 실제 값은 설정의 운영시간(finance.store_hours, lib/checklist/hours). 서버는 늘 읽어 온 값을 넘긴다. */
export const CLOSED_WEEKDAYS: ClosedDays = { pangyo: [], yangjae: [1] };

/**
 * 담당 지정 — 2026-12-15 대표 지시로 켰다: 그날 근무표에서 그 조인 사람만 체크·제출한다(운영진도 조에 없으면 보기만). 다른 지점·다른 조는 보기 전용.
 * 근무표가 없어 조가 정해지지 않은 날만 지점 직원이 「맡기」로 들어온다(checklist_takeovers 에 남는다). false 면 지점 재직자 누구나 체크한다.
 */
export const CREW_ASSIGNMENT = true;

/** 책임자만 제출하게 할지 — 끔: 그 조 누구나 제출한다. 책임자 표시·넘기기도 함께 숨긴다. */
export const LEAD_ONLY_SUBMIT = false;

/** 직원에게 체크리스트를 주는 지점 — 판교 시범(2026-11-10~) 후 기준을 충족하면 양재를 더한다. 운영진은 전 지점을 보고 쓸 수 있다. */
export const ENABLED_STORES: StoreId[] = ['pangyo'];
export const isEnabledStore = (store: StoreId): boolean => ENABLED_STORES.includes(store);

/** 이 지점에서 공용 기기로 쓰는가 — 그렇다면 기록마다 근무자를 골라야 한다(finance.checklist_devices, 2026-12-11) */
export const isDeviceFor = (a: { deviceStores: StoreId[] }, store: unknown): boolean => a.deviceStores.includes(store as StoreId);

/**
 * 체크 마감 시각(KST 'HH:MM') — 그날 이 시각이 지나면 담당·관리 담당·운영진 누구도 체크·제출할 수 없다(2026-12-11 대표 결정).
 * 지점 · 요일별로 그 지점 관리 담당이 정한다(finance.checklist_deadlines). 정하지 않은 요일은 운영시간의 마감 종료 30분 뒤(lib/checklist/hours), 그것도 없으면 자정까지.
 */
export type Deadlines = Record<StoreId, (string | null)[]>; // 요일(0=일)별 'HH:MM' 또는 null
export const NO_DEADLINES = (): Deadlines => ({ pangyo: Array(7).fill(null), yangjae: Array(7).fill(null) });
/** 그날의 마감 시각 — 없으면 null(자정까지) */
export const deadlineOf = (deadlines: Deadlines, store: StoreId, date: string): string | null => deadlines[store]?.[weekdayOf(date)] ?? null;

/**
 * 조의 체크 기한(2026-12-15 대표 지시) — 여는 조(규칙 open)는 그 조 근무자의 퇴근 시각(가장 늦은 사람)까지.
 * 지점 기한이 더 이르면 지점 기한. 근무표에 시각이 없으면 지점 기한 그대로. offAtMin 은 자정부터 분.
 */
export function shiftDeadline(rule: CrewRule, storeLimit: string | null, offAtMin: number | null): string | null {
  if (rule !== 'open' || offAtMin == null || offAtMin >= 1440) return storeLimit;
  const off = `${String(Math.floor(offAtMin / 60)).padStart(2, '0')}:${String(offAtMin % 60).padStart(2, '0')}`;
  return storeLimit && storeLimit < off ? storeLimit : off;
}

/** KST 'HH:MM' */
export const kstHm = (now = new Date()): string =>
  now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });

/** 오늘(today)의 체크 마감이 지났는가 — date 는 KST 날짜, hm 은 지금 KST 시각. 지난 날짜는 언제나 지났다. */
export function isPastDeadline(limit: string | null, date: string, today: string, hm: string): boolean {
  if (date < today) return true;
  if (date > today) return false;
  return !!limit && hm >= limit;
}

/** 이날 이전은 운영 전이라 미제출로 치지 않는다. 시범이 미뤄지면 함께 옮긴다. */
export const STORE_START: Partial<Record<StoreId, string>> = { pangyo: '2026-12-11' };

/** 지난날인데 제출되지 않았는가 — 운영 시작 전 날짜는 제외. */
export function isMissed(store: StoreId, date: string, today: string, submittedAt: string | null): boolean {
  const start = STORE_START[store];
  return !submittedAt && date < today && !!start && date >= start;
}

/** 사진 보관 기간 — 지나면 사진만 지우고 체크 기록은 남긴다. */
export const PHOTO_RETENTION_DAYS = 90;
export const photoCutoff = (now: Date): string => new Date(now.getTime() - PHOTO_RETENTION_DAYS * 86_400_000).toISOString();

export const weekdayOf = (ymd: string): number => new Date(ymd + 'T00:00:00Z').getUTCDay();
export const isClosedDay = (store: StoreId, ymd: string, closed: ClosedDays = CLOSED_WEEKDAYS): boolean => closed[store].includes(weekdayOf(ymd));

/**
 * 자동 제안 — 실제 근무 기준(달라진 것만 기록, 작성 중인 주의 계획은 제외).
 * 가장 일찍 시작하는 사람들 = 오픈, 가장 늦게 끝나는 사람들 = 마감, 나머지 = 미들. 한 명이면 오픈·마감 두 장 다 그 사람.
 */
export function assignmentsFor(
  shifts: Shift[],
  store: StoreId,
  date: string,
  isPublished: (s: Shift) => boolean,
): Record<CrewRule, number[]> {
  const today = effectiveActual(
    shifts.filter((s) => s.store === store && s.date === date),
    isPublished,
  ).filter((s) => !s.isOff && s.start != null && s.end != null);
  if (today.length === 0) return { open: [], middle: [], close: [], all: [] };
  const first = Math.min(...today.map((s) => s.start!));
  const last = Math.max(...today.map((s) => s.end!));
  const unique = (ids: number[]) => Array.from(new Set(ids));
  const open = unique(today.filter((s) => s.start === first).map((s) => s.staffId));
  const close = unique(today.filter((s) => s.end === last).map((s) => s.staffId));
  // 미들 = 오픈도 마감도 아닌 그날 근무자(2026-12-04 미들 장 추가)
  const middle = unique(today.map((s) => s.staffId)).filter((id) => !open.includes(id) && !close.includes(id));
  // all = 그날 근무자 모두 — 직접 만든 조의 기본값(2026-12-11)
  return { open, middle, close, all: unique(today.map((s) => s.staffId)) };
}

/** 이 날짜가 그 달의 몇째 ○요일인지에 맞는가 — week 1~4=첫째~넷째, 5=마지막(그 달에 같은 요일이 더 없음). */
export function isMonthWeek(date: string, week: number): boolean {
  const day = Number(date.slice(8, 10));
  if (week >= 5) return day + 7 > new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
  return Math.ceil(day / 7) === week;
}

/** 이 날짜에 할 항목 — 켜진 것 중 매일 / 그 요일 / 매월 몇째 그 요일. 표시 순서대로. */
export function itemsDue(items: ChecklistItem[], date: string): ChecklistItem[] {
  const dow = weekdayOf(date);
  return items
    .filter((i) => {
      if (!i.active) return false;
      if (i.frequency === 'daily') return true;
      if (i.weekday !== dow) return false;
      return i.frequency === 'weekly' || isMonthWeek(date, i.monthWeek ?? 1);
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

/** 제출을 막는 항목 — 체크도 사유도 없거나, 사진 필수인데 사진 없이 완료 처리된 항목. */
export function unfinishedItems(
  items: ChecklistItem[],
  checks: { itemId: number; status: 'done' | 'skipped'; hasPhoto: boolean }[],
): ChecklistItem[] {
  const byItem = new Map(checks.map((c) => [c.itemId, c]));
  return items.filter((i) => {
    const c = byItem.get(i.id);
    if (!c) return true;
    return c.status === 'done' && i.photoRequired && !c.hasPhoto;
  });
}

/** 항목의 카테고리 — 비었거나 지워진 카테고리면 첫 카테고리. 카테고리가 하나도 없으면 null. */
export function categoryOf(item: { categoryId?: number | null }, categories: { id: number }[]): number | null {
  if (categories.length === 0) return null;
  return categories.some((c) => c.id === item.categoryId) ? (item.categoryId as number) : categories[0].id;
}

/**
 * 헤더 탭 — 항목이 있는 카테고리만, 카테고리 순서대로. 진행률 = 처리한(완료 + 못 함) 항목 / 전체, 반올림 %.
 * categories 는 그 지점 것만 넘긴다.
 */
export function categoryTabs<C extends { id: number; name: string }>(
  items: { id: number; categoryId?: number | null }[],
  checks: { itemId: number }[],
  categories: C[],
): { id: number; name: string; total: number; finished: number; pct: number }[] {
  const checked = new Set(checks.map((c) => c.itemId));
  return categories
    .map((c) => {
      const own = items.filter((i) => categoryOf(i, categories) === c.id);
      const finished = own.filter((i) => checked.has(i.id)).length;
      return { id: c.id, name: c.name, total: own.length, finished, pct: own.length ? Math.round((finished / own.length) * 100) : 0 };
    })
    .filter((t) => t.total > 0);
}

/** 시각 순 — 「07:00」 이른 것부터, 시각이 없는 것은 맨 아래. 같은 시각 · 둘 다 없음은 원래 순서 그대로(안정 정렬). */
export function byDueTime<T extends { dueTime?: string | null }>(items: T[]): T[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (a.it.dueTime ?? '99').localeCompare(b.it.dueTime ?? '99') || a.i - b.i)
    .map((x) => x.it);
}

/** 구역(카테고리)별로 묶기 — 묶음 순서는 항목 순서를 따르고, 묶음 안은 시각 순(2026-12-11). */
export function groupBySection<T extends { section: string; dueTime?: string | null }>(items: T[]): { section: string; items: T[] }[] {
  const out: { section: string; items: T[] }[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.section === it.section) last.items.push(it);
    else out.push({ section: it.section, items: [it] });
  }
  return out.map((g) => ({ ...g, items: byDueTime(g.items) }));
}

/** 업무 시각 형식 — 5분 단위 「HH:M0」 「HH:M5」(2026-12-16, 예전 10분) */
export const isDueTime = (v: unknown): v is string => typeof v === 'string' && /^([01][0-9]|2[0-3]):[0-5][05]$/.test(v);

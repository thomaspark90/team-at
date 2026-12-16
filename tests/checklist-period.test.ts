import { describe, expect, it } from 'vitest';
import { canClear, datesOf, dropStale, isLate, occurrences, periodRange, upcoming, type DayRun, type PeriodCheck } from '@/lib/checklist/period';
import type { ChecklistItem } from '@/lib/checklist/types';

const item = (id: number, o: Partial<ChecklistItem> = {}): ChecklistItem => ({
  id, store: 'pangyo', shiftType: 'open', section: '청소', label: `업무 ${id}`, detail: '', frequency: 'weekly', weekday: 3, monthWeek: 1, photoRequired: false, active: true, origin: 'app', sortOrder: id, categoryId: null, dueTime: null, ...o,
});
const TODAY = '2026-12-16'; // 수요일
const find = (items: ChecklistItem[], o: { period?: 'week' | 'month'; runs?: DayRun[]; frozenThrough?: string; isClosed?: (d: string) => boolean } = {}) =>
  occurrences({ period: 'week', today: TODAY, items, runs: [], frozenThrough: '', start: '2026-12-01', isClosed: () => false, ...o }).map((x) => `${x.item.id}@${x.due}`);

describe('주간 · 월간 기간', () => {
  it('주는 월요일부터 일요일, 달은 1일부터 말일', () => {
    expect(periodRange('week', TODAY)).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(periodRange('month', '2027-02-28')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
    expect(datesOf(periodRange('month', TODAY))).toHaveLength(31);
  });
});

describe('실제 날짜', () => {
  it('마지막 주는 넷째 주에 끝나는 달에도 빠지지 않는다', () => {
    expect(upcoming('month', 0, 5, TODAY)).toEqual(['2026-12-27', '2027-01-31', '2027-02-28']);
    expect(upcoming('month', 3, 5, TODAY, 12).map((d) => d.slice(0, 7))).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11']);
  });
  it('오늘이 그날이면 오늘부터', () => {
    expect(upcoming('week', 3, 1, TODAY, 2)).toEqual(['2026-12-16', '2026-12-23']);
    expect(upcoming('month', 3, 3, TODAY, 2)).toEqual(['2026-12-16', '2027-01-20']);
  });
});

describe('이번 주 · 이번 달 일정', () => {
  it('정한 요일에 한 번. 매일 업무와 다른 기간은 섞이지 않는다', () => {
    const items = [item(1), item(2, { weekday: 5 }), item(3, { frequency: 'daily', weekday: null }), item(4, { frequency: 'monthly', weekday: 3, monthWeek: 3 })];
    expect(find(items)).toEqual(['1@2026-12-16', '2@2026-12-18']);
    expect(find(items, { period: 'month' })).toEqual(['4@2026-12-16']);
  });
  it('지난 요일은 그날 고정된 목록을 따른다 — 새로 넣은 업무는 못 한 일이 아니다', () => {
    const monday = [item(1, { weekday: 1 })];
    expect(find(monday)).toEqual(['1@2026-12-14']); // 아직 고정 전이면 지금 목록
    expect(find(monday, { frozenThrough: '2026-12-15' })).toEqual([]); // 고정했는데 기록이 없다 = 그날은 없던 업무
    expect(find([], { frozenThrough: '2026-12-15', runs: [{ date: '2026-12-14', shiftType: 'open', submitted: true, snapshot: monday }] })).toEqual(['1@2026-12-14']);
  });
  it('휴무일과 운영 시작 전은 뺀다', () => {
    expect(find([item(1)], { isClosed: (d) => d === TODAY })).toEqual([]);
    expect(occurrences({ period: 'week', today: TODAY, items: [item(1, { weekday: 1 })], runs: [], frozenThrough: '', start: TODAY, isClosed: () => false })).toEqual([]);
  });
});

describe('못 한 업무', () => {
  const t = (itemId: number, due: string, check: PeriodCheck | null = null) => ({ itemId, due, check });
  const check = (doneOn: string): PeriodCheck => ({ id: 1, source: 'run', byName: '홍길동', doneAt: `${doneOn}T05:00:00Z`, doneOn, hasPhoto: false, photoExpired: false, clearable: true });
  it('정한 날이 지나야 못 한 업무', () => {
    expect(isLate(t(1, '2026-12-15'), TODAY)).toBe(true);
    expect(isLate(t(1, TODAY), TODAY)).toBe(false);
    expect(isLate(t(1, '2026-12-15', check(TODAY)), TODAY)).toBe(false);
  });
  it('지운 업무와 요일을 뒤로 옮긴 업무는 빼고, 한 기록은 남긴다', () => {
    const rows = [t(1, '2026-12-14'), t(2, '2026-12-14'), t(2, '2026-12-18'), t(3, '2026-12-14'), t(4, '2026-12-14', check('2026-12-14'))];
    expect(dropStale(rows, TODAY, new Set([1, 2])).map((x) => `${x.itemId}@${x.due}`)).toEqual(['1@2026-12-14', '2@2026-12-18', '4@2026-12-14']);
  });
  it('오늘 한 것만 되돌리고 지난 날은 운영진만', () => {
    expect(canClear({ doneOn: TODAY }, TODAY, false)).toBe(true);
    expect(canClear({ doneOn: '2026-12-15' }, TODAY, false)).toBe(false);
    expect(canClear({ doneOn: '2026-12-15' }, TODAY, true)).toBe(true);
  });
});

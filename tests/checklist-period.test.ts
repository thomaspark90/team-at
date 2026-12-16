import { describe, expect, it } from 'vitest';
import { canClear, doneTasks, isLate, openDaysLeft, openTasks, parseTask, periodRange, previousStart, todayShare, type PeriodTask } from '@/lib/checklist/period';

const task = (id: number, o: Partial<PeriodTask> = {}): PeriodTask => ({ id, label: `업무 ${id}`, detail: '', photoRequired: false, sortOrder: id * 10, late: false, check: null, ...o });
const check = (doneOn: string) => ({ id: 1, byName: '홍길동', doneAt: `${doneOn}T05:00:00Z`, doneOn, hasPhoto: false, photoExpired: false });
const ids = (l: PeriodTask[]) => l.map((t) => t.id);

describe('주간 · 월간 기간', () => {
  it('주는 월요일부터 일요일, 달은 1일부터 말일', () => {
    expect(periodRange('week', '2026-12-16')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(periodRange('week', '2026-12-20')).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(periodRange('month', '2026-12-16')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    expect(periodRange('month', '2027-02-28')).toEqual({ start: '2027-02-01', end: '2027-02-28' });
  });
  it('앞 기간은 해를 넘어도 맞다', () => {
    expect(previousStart('week', '2027-01-01')).toBe('2026-12-21');
    expect(previousStart('month', '2027-01-15')).toBe('2026-12-01');
  });
  it('남은 날은 오늘을 포함하고 휴무일을 뺀다. 최소 1', () => {
    expect(openDaysLeft('2026-12-16', '2026-12-20', () => false)).toBe(5);
    expect(openDaysLeft('2026-12-14', '2026-12-20', (d) => d === '2026-12-14')).toBe(6);
    expect(openDaysLeft('2026-12-20', '2026-12-20', () => true)).toBe(1);
  });
});

describe('지난번에 못 한 업무', () => {
  it('지난 기간이 시작할 때 있던 업무만 못 함으로 본다', () => {
    expect(isLate('2026-12-07', '2026-12-07', false)).toBe(true);
    expect(isLate('2026-12-09', '2026-12-07', false)).toBe(false);
    expect(isLate('2026-12-01', '2026-12-07', true)).toBe(false);
  });
  it('남은 일 맨 앞에 온다', () => {
    expect(ids(openTasks([task(1), task(2, { late: true }), task(3, { check: check('2026-12-15') })]))).toEqual([2, 1]);
  });
});

describe('오늘 하면 좋은 일', () => {
  const six = [1, 2, 3, 4, 5, 6].map((n) => task(n));
  it('남은 일을 남은 날로 나눈다', () => {
    const r = todayShare({ tasks: six, daysLeft: 5 }, '2026-12-16');
    expect(ids(r.share)).toEqual([1, 2]);
    expect(ids(r.rest)).toEqual([3, 4, 5, 6]);
  });
  it('오늘 다른 일을 해도 그만큼 줄고, 다 하면 비어 있다', () => {
    const done = (n: number[]) => six.map((t) => (n.includes(t.id) ? { ...t, check: check('2026-12-16') } : t));
    expect(ids(todayShare({ tasks: done([5]), daysLeft: 5 }, '2026-12-16').share)).toEqual([1]);
    expect(ids(todayShare({ tasks: done([1, 2]), daysLeft: 5 }, '2026-12-16').share)).toEqual([]);
  });
  it('어제 한 일은 오늘 몫을 줄이지 않고, 마지막 날은 전부', () => {
    const y = six.map((t) => (t.id === 1 ? { ...t, check: check('2026-12-15') } : t));
    expect(todayShare({ tasks: y, daysLeft: 5 }, '2026-12-16').share).toHaveLength(1);
    expect(todayShare({ tasks: y, daysLeft: 1 }, '2026-12-16').share).toHaveLength(5);
  });
});

describe('체크 되돌리기 · 순서 · 입력', () => {
  it('오늘 한 것만 되돌리고 지난 날은 운영진만', () => {
    expect(canClear(check('2026-12-16'), '2026-12-16', false)).toBe(true);
    expect(canClear(check('2026-12-15'), '2026-12-16', false)).toBe(false);
    expect(canClear(check('2026-12-15'), '2026-12-16', true)).toBe(true);
  });
  it('한 일은 최근 것부터', () => {
    expect(ids(doneTasks([task(1, { check: check('2026-12-14') }), task(2, { check: check('2026-12-16') }), task(3)]))).toEqual([2, 1]);
  });
  it('빈 업무는 받지 않고 앞뒤 공백을 지운다', () => {
    expect(parseTask({ label: '  ' })).toBeTypeOf('string');
    expect(parseTask({ label: ' 계단 청소 ', photoRequired: true })).toEqual({ label: '계단 청소', photo_required: true });
    expect(parseTask({})).toEqual({});
  });
});

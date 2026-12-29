import { describe, expect, it } from 'vitest';
import { monthOfWeek, nextMonth, pendingWeeks, targetMonth, weeksOfMonth } from '@/lib/schedule/month-confirm';

describe('달 단위 스케줄 확정', () => {
  it('주는 목요일이 든 달에 속한다 — 한 주는 한 달에만', () => {
    expect(monthOfWeek('2026-12-28')).toBe('2026-12'); // 목 12/31
    expect(monthOfWeek('2027-01-04')).toBe('2027-01');
    expect(weeksOfMonth('2027-01')).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
    expect(weeksOfMonth('2027-02')).toEqual(['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22']);
    expect(weeksOfMonth('2026-12')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
    const all = ['2026-12', '2027-01', '2027-02', '2027-03'].flatMap(weeksOfMonth);
    expect(new Set(all).size).toBe(all.length);
  });
  it('해가 바뀌어도 다음 달을 센다', () => {
    expect(nextMonth('2026-12')).toBe('2027-01');
    expect(nextMonth('2026-11', 2)).toBe('2027-01');
  });
  it('지난 주와 이미 배포한 주는 확정 대상이 아니다', () => {
    expect(pendingWeeks('2026-12', new Set(), '2026-12-29')).toEqual(['2026-12-28']);
    expect(pendingWeeks('2027-01', new Set(['2027-01-04']), '2026-12-29')).toEqual(['2027-01-11', '2027-01-18', '2027-01-25']);
  });
  it('버튼의 달 — 배포 안 된 주가 남은 첫 달, 확정하면 다음 달로', () => {
    expect(targetMonth(new Set(), '2026-12-29')).toBe('2026-12');
    expect(targetMonth(new Set(['2026-12-28']), '2026-12-29')).toBe('2027-01');
    expect(targetMonth(new Set(['2026-12-28', ...weeksOfMonth('2027-01')]), '2026-12-29')).toBe('2027-02');
    expect(targetMonth(new Set(['2026-12-28', ...weeksOfMonth('2027-01'), ...weeksOfMonth('2027-02')]), '2026-12-29')).toBeNull();
  });
});

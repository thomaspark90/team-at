import { describe, expect, it } from 'vitest';
import { diffInRange, diffLine } from '@/lib/schedule/sheet-sync/diff';
import type { StoreSyncResult, TabResult } from '@/lib/schedule/sheet-sync/run';

const tab = (month: string, dates: string[], leavesAdded = 0, leavesRemoved = 0): TabResult => ({
  tab: month,
  month,
  fatal: null,
  changes: dates.map((date) => ({ name: '가', date, before: '', after: '09:00–18:00' })),
  overrides: [],
  leavesAdded,
  leavesRemoved,
  problems: [],
});
const result = (tabs: TabResult[]): StoreSyncResult => ({ store: 'pangyo', ok: true, error: null, addedStaff: [], reactivatedStaff: [], tabs });

describe('공유 기간의 시트 차이', () => {
  it('기간 안의 칸만 센다', () => {
    const r = result([tab('2027-01', ['2027-01-04', '2027-01-05', '2027-01-20'])]);
    expect(diffInRange(r, '2027-01-04', '2027-01-10')).toEqual({ cells: 2, leaves: 0 });
  });
  it('연차는 기간에 걸친 달의 것을 센다', () => {
    const r = result([tab('2027-01', [], 2, 1), tab('2027-02', [], 5)]);
    expect(diffInRange(r, '2027-01-25', '2027-01-31')).toEqual({ cells: 0, leaves: 3 });
    expect(diffInRange(r, '2027-01-28', '2027-02-03')).toEqual({ cells: 0, leaves: 8 });
  });
  it('다른 것이 없으면 문구도 없다', () => {
    expect(diffLine({ cells: 0, leaves: 0 })).toBeNull();
    expect(diffLine({ cells: 12, leaves: 1 })).toContain('근무 12칸 · 연차 1건');
  });
});

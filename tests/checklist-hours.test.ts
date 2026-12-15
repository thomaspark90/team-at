import { describe, expect, it } from 'vitest';
import { autoDeadline, closedDaysOf, mergeDeadlines, parseHours, type DayHours, type StoreHours } from '@/lib/checklist/hours';
import { isClosedDay } from '@/lib/checklist/logic';
import { buildOverview } from '@/lib/checklist/overview';

const day = (o: Partial<DayHours> = {}): DayHours => ({ closed: false, prep: '07:00', open: '08:00', close: '18:00', wrap: '19:00', ...o });
const off: DayHours = { closed: true, prep: null, open: null, close: null, wrap: null };

describe('운영시간', () => {
  it('체크 기한은 마감 종료 30분 뒤, 휴무 · 미정 · 자정을 넘으면 없음', () => {
    expect(autoDeadline(day())).toBe('19:30');
    expect(autoDeadline(day({ close: '21:30', wrap: '22:00' }))).toBe('22:30');
    expect(autoDeadline(off)).toBeNull();
    expect(autoDeadline(null)).toBeNull();
    expect(autoDeadline(day({ wrap: '23:30' }))).toBeNull();
  });
  it('직접 정한 기한은 운영시간이 덮지 않는다', () => {
    const manual = [null, null, null, null, null, '22:30', null];
    expect(mergeDeadlines(manual, Array(7).fill(day()))).toEqual(['19:30', '19:30', '19:30', '19:30', '19:30', '22:30', '19:30']);
  });
  it('적지 않은 요일의 휴무는 예전 값, 적은 요일은 적은 대로', () => {
    const hours: StoreHours = { pangyo: [null, null, off, null, null, null, null], yangjae: Array(7).fill(null) };
    expect(closedDaysOf(hours)).toEqual({ pangyo: [2], yangjae: [1] });
    const opened: StoreHours = { ...hours, yangjae: [null, day(), null, null, null, null, null] };
    expect(isClosedDay('yangjae', '2026-12-14', closedDaysOf(opened))).toBe(false);
  });
  it('시각 순서와 빠진 칸을 거른다', () => {
    expect(parseHours({ ...day() })).toEqual(day());
    expect(parseHours({ closed: true, prep: '07:00' })).toEqual(off);
    expect(typeof parseHours({ ...day({ open: '06:00' }) })).toBe('string');
    expect(typeof parseHours({ ...day({ wrap: null }) })).toBe('string');
    expect(typeof parseHours({ ...day({ prep: '07:05' }) })).toBe('string');
  });
  it('나중에 휴무로 바꿔도 지난 기록은 남는다', () => {
    const snap = [{ id: 1, store: 'pangyo' as const, shiftType: 'open', section: '바', label: '가', detail: '', frequency: 'daily' as const, weekday: null, photoRequired: false, active: true, origin: 'app' as const, sortOrder: 1 }];
    const out = buildOverview(['2026-12-12', '2026-12-13'], { store: 'pangyo', today: '2026-12-15', items: snap, runs: [{ id: 1, date: '2026-12-12', submitted: false, snapshot: snap }], checks: [], closed: { pangyo: [6, 0], yangjae: [] } });
    expect(out[0].items).toHaveLength(1);
    expect(out[1].items).toBeNull();
  });
});

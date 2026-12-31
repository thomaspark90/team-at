import { describe, expect, it } from 'vitest';
import { awayByDay, elsewhereByDay, monthWeeks, peopleByDay, shiftMonth } from '@/lib/schedule/month';
import { weekDays } from '@/lib/schedule/time';
import type { Shift, WeekData } from '@/lib/schedule/types';

let id = 0;
const shift = (p: Partial<Shift>): Shift => ({ id: ++id, date: '2026-12-15', store: 'yangjae', staffId: 1, kind: 'plan', isOff: false, source: 'app', uncertain: false, start: 480, end: 1020, ...p });
const week = (shifts: Shift[]) => ({ weekStart: '2026-12-14', days: weekDays('2026-12-14'), staff: [{ id: 1, name: '가' }, { id: 2, name: '나' }], shifts }) as unknown as WeekData;

describe('근무표 월 보기', () => {
  it('달을 옮기면 해도 넘어간다', () => {
    expect([shiftMonth('2026-12', 1), shiftMonth('2026-01', -1), shiftMonth('2026-12', 0)]).toEqual(['2027-01', '2025-12', '2026-12']);
  });
  it('그 달이 걸치는 주를 모두 부른다', () => {
    expect(monthWeeks('2026-12')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
    expect(monthWeeks('2027-02')).toHaveLength(4); // 월요일에 시작하는 28일짜리 달
  });
  it('출근 빠른 순으로, 나눠 일한 사람은 한 명으로 센다', () => {
    const r = peopleByDay([week([shift({ staffId: 2, start: 720, end: 1260 }), shift({ start: 480, end: 720 }), shift({ start: 1020, end: 1260 })])], 'yangjae').get('2026-12-15')!;
    expect(r.map((p) => p.name)).toEqual(['가', '나']);
    expect(r[0].time).toContain(', ');
  });
  it('다른 지점 근무는 그 사람 것만, 쉬었음은 빼고 실제 기록을 먼저 본다', () => {
    const w = week([
      shift({}), // 이 지점 — 뺀다
      shift({ store: 'pangyo', start: 600, end: 1140 }),
      shift({ store: 'pangyo', staffId: 2 }), // 다른 사람 — 뺀다
      shift({ store: 'pangyo', date: '2026-12-16' }),
      shift({ store: 'pangyo', date: '2026-12-16', kind: 'actual', isOff: true, start: undefined, end: undefined }), // 쉬었음 기록이 계획을 이긴다
    ]);
    const r = elsewhereByDay([w], 'yangjae', 1);
    expect(r.get('2026-12-15')).toEqual([{ store: 'pangyo', start: 600, end: 1140 }]);
    expect(r.has('2026-12-16')).toBe(false);
    expect(elsewhereByDay([w], 'pangyo', 1).get('2026-12-15')).toEqual([{ store: 'yangjae', start: 480, end: 1020 }]);
  });
  it('휴가자는 이름순으로, 그날 근무한 사람은 뺀다', () => {
    const w = { ...week([shift({ staffId: 1 })]), away: [{ staffId: 2, date: '2026-12-15' }, { staffId: 1, date: '2026-12-15' }, { staffId: 1, date: '2026-12-16' }, { staffId: 9, date: '2026-12-16' }] } as WeekData;
    const r = awayByDay([w], 'yangjae');
    expect(r.get('2026-12-15')).toEqual([{ staffId: 2, name: '나' }]);
    expect(r.get('2026-12-16')).toEqual([{ staffId: 1, name: '가' }]); // 명부에 없는 9 는 뺀다
  });
  it('실제 기록이 계획을 이기고, 쉬었음·다른 지점은 빼고 보여준다', () => {
    const r = peopleByDay([week([shift({}), shift({ kind: 'actual', isOff: true, start: undefined, end: undefined }), shift({ staffId: 2, store: 'pangyo' }), shift({ date: '2026-12-16', kind: 'actual', staffId: 2 })])], 'yangjae');
    expect(r.get('2026-12-15')).toEqual([]);
    expect(r.get('2026-12-16')!.map((p) => p.name)).toEqual(['나']);
  });
});

import { describe, expect, it } from 'vitest';
import { monthOfTab, parseRange, parseTab } from '@/lib/schedule/sheet-sync/parse';
import { planSync } from '@/lib/schedule/sheet-sync/plan';

// 2027년 1월 1일 = 금요일
const grid = (staff: string[][], extra: string[][] = [], codes?: string[][]): string[][] => [
  ['직원명', '1(금)', '2(토)', '3(일)', '4(월)', '', '근무일'],
  ...staff,
  ...extra,
  ['오픈인원', '1명', '1명', '1명', '1명'],
  ['총 근무 인원', '2명', '2명', '2명', '2명'],
  [],
  ['근무 코드'],
  ['코드'],
  ...(codes ?? [
    ['O', '오픈', '07:00-16:00'],
    ['M', '미들', '10:30-16:00'],
    ['C', '마감', '13:00-22:00'],
    ['OFF', '휴무', ''],
    ['AL', '연차', ''],
  ]),
];
const O = { start: 420, end: 960 };

describe('근무표 시트 해석', () => {
  it('탭 이름 → 달', () => {
    expect(monthOfTab('27년1월')).toBe('2027-01');
    expect(monthOfTab('2027년 12월')).toBe('2027-12');
    expect(monthOfTab('근무 코드')).toBeNull();
    expect(monthOfTab('27년13월')).toBeNull();
    expect(monthOfTab('27년1월(공유용)')).toBeNull(); // 복사본 탭은 읽지 않는다
    expect(monthOfTab(' 27년 1월 ')).toBe('2027-01');
  });

  it('시간 범위', () => {
    expect(parseRange('07:00-16:00')).toEqual(O);
    expect(parseRange('07-14시')).toEqual({ start: 420, end: 840 });
    expect(parseRange('10:30~16')).toEqual({ start: 630, end: 960 });
    expect(parseRange('오픈')).toBeNull();
    expect(typeof parseRange('07:10-16:00')).toBe('string');
    expect(typeof parseRange('16-07')).toBe('string');
  });

  it('코드 · 휴무 · 연차 · 다른 지점 · 빈 칸', () => {
    const t = parseTab(grid([['가', 'O', 'OFF', 'AL', '판교'], ['나', 'm', '', 'C', 'OFF']]), '2027-01');
    expect(t.fatal).toBeNull();
    expect(t.days).toEqual(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
    expect(t.staff[0].cells['2027-01-01']).toEqual({ kind: 'work', segments: [O] });
    expect(t.staff[0].cells['2027-01-02']).toEqual({ kind: 'none' });
    expect(t.staff[0].cells['2027-01-03']).toEqual({ kind: 'leave' });
    expect(t.staff[0].cells['2027-01-04']).toEqual({ kind: 'none' });
    expect(t.staff[1].cells['2027-01-01']).toEqual({ kind: 'work', segments: [{ start: 630, end: 960 }] });
    expect(t.staff[1].cells['2027-01-02']).toEqual({ kind: 'none' });
    expect(t.problems).toEqual([]);
  });

  it('모르는 코드 · 시간 없는 코드는 그대로 두고 알린다', () => {
    const t = parseTab(grid([['가', 'X', 'O', 'M', 'OFF']], [], [['O', '오픈', '07:00-16:00'], ['M', '미들', '']]), '2027-01');
    expect(t.staff[0].cells['2027-01-01']).toEqual({ kind: 'keep' });
    expect(t.staff[0].cells['2027-01-03']).toEqual({ kind: 'keep' });
    expect(t.staff[0].cells['2027-01-04']).toEqual({ kind: 'none' }); // OFF 는 코드 표에 없어도 휴무
    expect(t.problems.join()).toContain('X');
    expect(t.problems.join()).toContain('M(코드 표에 시간 없음)');
  });

  it('특이사항 — 그 날 그 사람의 시간만 바꾼다', () => {
    const t = parseTab(grid([['홍원식', 'OFF', 'O', 'O', 'OFF'], ['나', 'O', 'O', 'O', 'O']], [['', '', '*홍원식님 07-14시 근무', '', '']]), '2027-01');
    expect(t.staff[0].cells['2027-01-02']).toEqual({ kind: 'work', segments: [{ start: 420, end: 840 }] });
    expect(t.staff[0].cells['2027-01-03']).toEqual({ kind: 'work', segments: [O] });
    expect(t.staff[1].cells['2027-01-02']).toEqual({ kind: 'work', segments: [O] });
    expect(t.overrides).toEqual(['1/2 홍원식 07-14시']);
    expect(t.problems).toEqual([]);
  });

  it('특이사항 — 못 읽거나, 없는 이름이거나, 쉬는 날이면 반영하지 않고 알린다', () => {
    const t = parseTab(grid([['가', 'OFF', 'O', 'O', 'O']], [['', '*가님 07-14시', '행사 준비', '*다님 07-14시', '']]), '2027-01');
    expect(t.overrides).toEqual([]);
    expect(t.problems).toHaveLength(3);
    expect(t.staff[0].cells['2027-01-02']).toEqual({ kind: 'work', segments: [O] });
  });

  it('머리줄 요일이 달력과 다르면 탭을 통째로 반영하지 않는다', () => {
    expect(parseTab(grid([['가', 'O', 'O', 'O', 'O']]), '2027-02').fatal).toContain('요일');
    expect(parseTab([['이름', '1(금)']], '2027-01').fatal).toContain('직원명');
    expect(parseTab(grid([]), '2027-01').fatal).toContain('직원 줄');
  });
});

describe('시트 ↔ 앱 계획 비교', () => {
  const tab = parseTab(grid([['가', 'O', 'OFF', 'AL', 'X'], ['나', 'O', 'O', 'O', 'O']]), '2027-01');
  const ids = new Map([['가', 1], ['나', 2]]);
  const names = new Map([[1, '가'], [2, '나'], [3, '다']]);
  const sh = (id: number, staffId: number, d: number, start: number, end: number, source = 'app') => ({ id, staffId, date: `2027-01-0${d}`, start, end, source });

  it('같은 칸은 건드리지 않고, 다른 칸만 시트 값으로 바꾼다(앱에서 고친 칸 포함)', () => {
    const p = planSync(tab, ids, names, [sh(10, 1, 1, 420, 960), sh(11, 1, 2, 420, 840), sh(12, 1, 4, 600, 1140), sh(13, 2, 1, 600, 1140)], []);
    expect(p.deleteShiftIds.sort()).toEqual([11, 13]); // 1/1 가 = 같음, 1/4 가 = 모르는 코드라 유지
    expect(p.insertShifts).toEqual([
      { staffId: 2, date: '2027-01-01', start: 420, end: 960 },
      { staffId: 2, date: '2027-01-02', start: 420, end: 960 },
      { staffId: 2, date: '2027-01-03', start: 420, end: 960 },
      { staffId: 2, date: '2027-01-04', start: 420, end: 960 },
    ]);
    expect(p.changes.find((c) => c.name === '가' && c.date === '2027-01-02')).toEqual({ name: '가', date: '2027-01-02', before: '7–14', after: '' });
    expect(p.changes.find((c) => c.name === '나' && c.date === '2027-01-01')?.before).toBe('10–19');
  });

  it('두 번째 실행은 아무것도 바꾸지 않는다', () => {
    const first = planSync(tab, ids, names, [], []);
    const again = planSync(
      tab,
      ids,
      names,
      first.insertShifts.map((s, i) => ({ id: i + 1, ...s, source: 'sheet' })),
      first.insertLeaves.map((l, i) => ({ id: i + 1, ...l, source: 'sheet' })),
    );
    expect(first.insertLeaves).toEqual([{ staffId: 1, date: '2027-01-03' }]);
    expect(again.changes).toEqual([]);
    expect(again.deleteShiftIds.length + again.insertShifts.length + again.deleteLeaveIds.length + again.insertLeaves.length).toBe(0);
  });

  it('연차 — 시트에서 넣은 것만 지우고, 앱에서 승인한 것은 두고 알린다', () => {
    const p = planSync(tab, ids, names, [], [
      { id: 1, staffId: 1, date: '2027-01-02', source: 'sheet' }, // 시트는 이제 OFF
      { id: 2, staffId: 2, date: '2027-01-01', source: 'app' }, // 시트는 근무
      { id: 3, staffId: 1, date: '2027-01-03', source: 'app' }, // 이미 있음
    ]);
    expect(p.deleteLeaveIds).toEqual([1]);
    expect(p.insertLeaves).toEqual([]);
    expect(p.problems.join()).toContain('나');
  });

  it('시트에서 빠진 사람 — 시트에서 들어온 계획만 지우고, 앱에서 넣은 계획은 남긴다', () => {
    const p = planSync(tab, ids, names, [sh(20, 3, 1, 420, 960, 'sheet'), sh(21, 3, 2, 420, 960, 'app'), sh(22, 3, 9, 420, 960, 'sheet')], []);
    expect(p.deleteShiftIds).toEqual([20]); // 1/9 는 탭에 없는 날
    expect(p.problems.join()).toContain('다');
  });
});

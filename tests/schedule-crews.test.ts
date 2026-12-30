import { describe, expect, it } from 'vitest';
import { dayKind, fmtHour, storeHours } from '@/lib/schedule/hours';
import { crewDefsFor, crewRows, crewsOfDay, extraSegments, rosterGroups } from '@/lib/schedule/crews';
import { shiftsByDay } from '@/lib/schedule/month';
import type { Shift, WeekData } from '@/lib/schedule/types';

let n = 0;
const sh = (staffId: number, a: number, b: number, o: Partial<Shift> = {}): Shift => ({ id: ++n, date: '2026-12-29', store: 'pangyo', staffId, kind: 'plan', isOff: false, source: 'app', uncertain: false, start: a * 60, end: b * 60, ...o });
const name = (id: number) => `사람${id}`;
const ids = (c: ReturnType<typeof crewsOfDay>) => ({ open: c.open.map((p) => p.id), middle: c.middle.map((p) => p.id), close: c.close.map((p) => p.id) });

describe('스케줄 조 나누기', () => {
  it('가장 일찍 시작 = 오픈, 가장 늦게 끝 = 마감, 나머지 = 미들', () => {
    expect(ids(crewsOfDay([sh(1, 7, 14), sh(2, 7, 16), sh(3, 9, 16), sh(4, 10, 19), sh(5, 12, 19)], name))).toEqual({ open: [1, 2], middle: [3], close: [4, 5] });
  });
  it('한 명이면 오픈이자 마감 — 줄은 오픈에 한 번만', () => {
    const c = crewsOfDay([sh(1, 7, 16)], name);
    expect(ids(c)).toEqual({ open: [1], middle: [], close: [1] });
    expect(crewRows(c).map((g) => [g.key, g.count, g.people.length])).toEqual([['open', 1, 1]]);
  });
  it('휴무 · 시각 없는 근무는 빼고, 나눠 일한 사람은 첫 출근 ~ 마지막 퇴근으로 본다', () => {
    const c = crewsOfDay([sh(1, 7, 11), sh(1, 15, 19), sh(2, 8, 12), sh(3, 6, 20, { isOff: true }), { ...sh(4, 0, 0), start: undefined, end: undefined }], name);
    expect(ids(c)).toEqual({ open: [1], middle: [2], close: [1] });
    expect(c.open[0].segments).toHaveLength(2);
  });
  it('실제 보기 — 조는 계획 시각으로 정하고 막대는 실제 시각, 계획 없던 사람은 실제 시각으로', () => {
    const plan = [sh(1, 7, 16), sh(2, 7, 16), sh(3, 10, 19)];
    const actual = [sh(1, 6.5, 17), sh(2, 7, 16), sh(3, 10, 20), sh(4, 9, 12)];
    const c = crewsOfDay(actual, name, plan);
    expect(ids(c)).toEqual({ open: [1, 2], middle: [4], close: [3] });
    expect(c.open[0]).toMatchObject({ start: 390, end: 1020 });
  });
  it('줄 순서 — 정규 먼저, 파트타임은 그 아래. 묶음 안은 조 순서 그대로', () => {
    const c = crewsOfDay([sh(1, 7, 16), sh(2, 7, 16), sh(3, 9, 16), sh(4, 10, 19), sh(5, 12, 19)], name);
    const g = rosterGroups(c, (id) => id === 1 || id === 4);
    expect(g.map((x) => [x.partTime, x.rows.map((r) => `${r.key}${r.person.id}`)])).toEqual([[false, ['open2', 'middle3', 'close5']], [true, ['open1', 'close4']]]);
    expect(rosterGroups(c, () => false)).toHaveLength(1);
  });
  it('근무가 없으면 빈 조', () => {
    expect(crewRows(crewsOfDay([], name))).toEqual([]);
  });
});

describe('계획보다 더 근무한 구간', () => {
  const m = (a: number, b: number) => ({ start: a * 60, end: b * 60 });
  it('일찍 나오면 앞, 늦게 가면 뒤', () => {
    expect(extraSegments([m(6, 17)], [m(7, 16)])).toEqual([m(6, 7), m(16, 17)]);
    expect(extraSegments([m(7, 18)], [m(7, 16)])).toEqual([m(16, 18)]);
  });
  it('계획대로거나 덜 일했으면 없다', () => {
    expect(extraSegments([m(7, 16)], [m(7, 16)])).toEqual([]);
    expect(extraSegments([m(8, 14)], [m(7, 16)])).toEqual([]);
  });
  it('계획이 없던 날은 전부, 나눠 짠 계획 사이를 메우면 그 사이', () => {
    expect(extraSegments([m(9, 13)], [])).toEqual([m(9, 13)]);
    expect(extraSegments([m(7, 19)], [m(7, 11), m(15, 19)])).toEqual([m(11, 15)]);
  });
});

describe('월 보기의 날짜별 근무', () => {
  it('그 지점의 시각 있는 근무만, 실제 기록이 있으면 계획 대신 그것', () => {
    const week = { days: ['2026-12-29'], staff: [], shifts: [sh(1, 7, 16), sh(1, 8, 17, { kind: 'actual' }), sh(2, 7, 14), sh(3, 7, 14, { isOff: true }), sh(4, 9, 18, { store: 'yangjae' })] } as unknown as WeekData;
    const day = shiftsByDay([week], 'pangyo').get('2026-12-29')!;
    expect(day.map((s) => [s.staffId, s.start! / 60, s.kind]).sort()).toEqual([[1, 8, 'actual'], [2, 7, 'plan']]);
  });
});

describe('조 시각을 정해 둔 지점(양재천)', () => {
  const day = [sh(1, 7, 16), sh(2, 7, 14), sh(3, 10, 19), sh(4, 13, 22), sh(5, 9, 18)];
  it('평일 — 오픈 7–16 · 마감 10–19, 미들 없음', () => {
    const defs = crewDefsFor('yangjae', '2026-12-29'); // 화
    expect(defs).toEqual([{ key: 'open', start: 420 }, { key: 'close', start: 600 }]);
    expect(ids(crewsOfDay(day, name, undefined, defs))).toEqual({ open: [2, 1], middle: [], close: [5, 3, 4] });
  });
  it('주말 — 오픈 7–16 · 미들 10–19 · 마감 13–22', () => {
    const defs = crewDefsFor('yangjae', '2027-01-02'); // 토
    expect(ids(crewsOfDay(day, name, undefined, defs))).toEqual({ open: [2, 1], middle: [5, 3], close: [4] });
    expect(crewDefsFor('yangjae', '2027-01-03')).toHaveLength(3); // 일
  });
  it('공휴일은 평일이어도 주말 조 시각 — 신정(금)에 미들이 마감으로 묶이지 않는다', () => {
    const defs = crewDefsFor('yangjae', '2027-01-01'); // 금 · 신정
    expect(defs).toEqual(crewDefsFor('yangjae', '2027-01-02'));
    expect(ids(crewsOfDay(day, name, undefined, defs))).toEqual({ open: [2, 1], middle: [5, 3], close: [4] });
    expect(crewDefsFor('pangyo', '2027-01-01')).toEqual(crewDefsFor('pangyo', '2027-01-02'));
  });
  it('한 사람은 한 조에만 — 모두 7–16 이어도 오픈만', () => {
    expect(ids(crewsOfDay([sh(1, 7, 16), sh(2, 7, 16)], name, undefined, crewDefsFor('yangjae', '2027-01-03')))).toEqual({ open: [1, 2], middle: [], close: [] });
  });
  it('판교 — 평일은 양재천과 같고, 주말은 오픈 9–18 · 마감 10–19', () => {
    expect(crewDefsFor('pangyo', '2026-12-29')).toEqual(crewDefsFor('yangjae', '2026-12-29'));
    const defs = crewDefsFor('pangyo', '2027-01-02'); // 토
    expect(defs).toEqual([{ key: 'open', start: 540 }, { key: 'close', start: 600 }]);
    expect(ids(crewsOfDay([sh(1, 9, 18), sh(2, 10, 19), sh(3, 8, 17), sh(4, 12, 19)], name, undefined, defs))).toEqual({ open: [3, 1], middle: [], close: [2, 4] });
  });
  it('조 시각을 주지 않으면 기존 규칙(가장 일찍 = 오픈, 가장 늦게 = 마감)', () => {
    expect(ids(crewsOfDay([sh(1, 7, 16), sh(2, 9, 16), sh(3, 10, 19)], name, undefined, null))).toEqual({ open: [1], middle: [2], close: [3] });
  });
});

describe('주말처럼 운영하는 날 · 운영시간', () => {
  it('토 · 일은 주말, 공휴일은 평일이어도 공휴일, 나머지는 null', () => {
    expect(dayKind('2027-01-02')).toBe('weekend');
    expect(dayKind('2027-01-03')).toBe('weekend');
    expect(dayKind('2027-01-01')).toBe('holiday'); // 금 · 신정
    expect(dayKind('2026-12-29')).toBeNull();
  });
  it('금요일 — 양재천만 길게 운영(주말 조 시각), 판교는 평일', () => {
    expect(dayKind('2027-01-08', 'yangjae')).toBe('friday');
    expect(dayKind('2027-01-08', 'pangyo')).toBeNull();
    expect(dayKind('2027-01-08')).toBeNull();
    expect(crewDefsFor('yangjae', '2027-01-08')).toEqual(crewDefsFor('yangjae', '2027-01-09'));
    expect(crewDefsFor('pangyo', '2027-01-08')).toEqual(crewDefsFor('pangyo', '2026-12-29'));
  });
  it('운영시간 — 양재천 평일 8–18:30 · 금 · 주말 · 공휴일 7–21:30, 판교 평일 8–18 · 주말 미정', () => {
    expect(storeHours('yangjae', '2026-12-29')).toEqual([8, 18.5]);
    expect(storeHours('yangjae', '2027-01-08')).toEqual([7, 21.5]);
    expect(storeHours('yangjae', '2027-01-01')).toEqual([7, 21.5]);
    expect(storeHours('yangjae', '2027-01-02')).toEqual([7, 21.5]);
    expect(storeHours('pangyo', '2026-12-29')).toEqual([8, 18]);
    expect(storeHours('pangyo', '2027-01-02')).toBeNull();
    expect([7, 18.5, 21.5].map(fmtHour)).toEqual(['7', '18:30', '21:30']);
  });
});

import { describe, expect, it } from 'vitest';
import { crewRows, crewsOfDay } from '@/lib/schedule/crews';
import type { Shift } from '@/lib/schedule/types';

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
  it('근무가 없으면 빈 조', () => {
    expect(crewRows(crewsOfDay([], name))).toEqual([]);
  });
});

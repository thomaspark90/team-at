import { describe, expect, it } from 'vitest';
import { itemsToSave, matchStaff, rowsFromScan, statusOf, toMin } from '@/lib/schedule/scan-match';
import { parseEntries } from '@/lib/schedule/image-scan';

const staff = [
  { id: 28, name: '장나은', active: true },
  { id: 1, name: '이우아', active: true },
  { id: 2, name: '이우혁', active: true },
  { id: 49, name: '최희원', active: false },
];
const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];

describe('스케줄 이미지 판독 → 확인 행', () => {
  it('toMin', () => {
    expect(toMin('07:00')).toBe(420);
    expect(toMin('7')).toBe(420);
    expect(toMin('10:30')).toBe(630);
    expect(toMin('24:00')).toBe(1440);
    expect(toMin('25:00')).toBeNull();
    expect(toMin(null)).toBeNull();
  });

  it('이름 매칭: 정확히 · 성 뺀 이름 · 호칭 · 애매하면 null · 퇴사자 제외', () => {
    expect(matchStaff('장나은', staff)).toBe(28);
    expect(matchStaff('나은', staff)).toBe(28);
    expect(matchStaff('나은님', staff)).toBe(28);
    expect(matchStaff('우', staff)).toBeNull();
    expect(matchStaff('희원', staff)).toBeNull();
    expect(matchStaff('홍길동', staff)).toBeNull();
  });

  it('상태: 기존 계획은 건너뜀(덮어쓰지 않음) · 30분 단위 · 주 밖 · 휴무 · 겹침', () => {
    const rows = rowsFromScan(
      [
        { name: '나은', date: '2026-12-15', start: '07:00', end: '16:00', off: false, raw: '7-16' },
        { name: '이우아', date: '2026-12-15', start: '10:00', end: '19:00', off: false, raw: '10-19' },
        { name: '이우혁', date: '2026-12-16', start: '10:10', end: '19:00', off: false, raw: '10:10-19' },
        { name: '홍길동', date: '2026-12-16', start: '07:00', end: '16:00', off: false, raw: '' },
        { name: '나은', date: '2026-12-22', start: '07:00', end: '16:00', off: false, raw: '' },
        { name: '나은', date: '2026-12-17', start: null, end: null, off: true, raw: 'OFF' },
        { name: '이우혁', date: '2026-12-18', start: '07:00', end: '12:00', off: false, raw: '' },
        { name: '이우혁', date: '2026-12-18', start: '11:00', end: '15:00', off: false, raw: '' },
        { name: '이우혁', date: '2026-12-19', start: '07:00', end: '11:00', off: false, raw: '' },
        { name: '이우혁', date: '2026-12-19', start: '17:00', end: '22:00', off: false, raw: '' },
      ],
      staff,
    );
    const st = statusOf(rows, days, new Set(['1|2026-12-15']));
    expect(Array.from(st.values())).toEqual(['ok', 'exists', 'invalid', 'unknown', 'outside', 'off', 'duplicate', 'duplicate', 'ok', 'ok']);
    expect(itemsToSave(rows, st)).toEqual([
      { staffId: 28, date: '2026-12-15', start: 420, end: 960 },
      { staffId: 2, date: '2026-12-19', start: 420, end: 660 },
      { staffId: 2, date: '2026-12-19', start: 1020, end: 1320 },
    ]);
    rows[0].include = false;
    expect(itemsToSave(rows, statusOf(rows, days, new Set()))).toHaveLength(3); // 이우아(기존 계획 없음) 포함, 뺀 나은 제외
  });

  it('모델 응답 파싱: 객체·배열·잘못된 날짜', () => {
    expect(parseEntries({ entries: [{ name: '나은', date: '12/15', start: '07:00', end: '16:00', raw: '7-16' }] })).toEqual([
      { name: '나은', date: null, start: '07:00', end: '16:00', off: false, raw: '7-16' },
    ]);
    expect(parseEntries([{ name: '', date: '2026-12-15' }, { name: '이우아', off: true }])).toHaveLength(1);
    expect(parseEntries('x')).toEqual([]);
  });
});

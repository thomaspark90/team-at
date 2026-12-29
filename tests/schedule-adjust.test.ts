import { describe, expect, it } from 'vitest';
import { adjustDelta, adjustedShift, canStaffRecord, changeText, daysLate, fmtDuration, lateLabel, recordableDates, staffDeadline } from '@/lib/schedule/adjust';

describe('근무 변동 — 근무자가 직접 남길 수 있는 기한', () => {
  it('근무한 날부터 2일 뒤 밤 12시까지', () => {
    expect(staffDeadline('2026-12-28')).toBe('2026-12-30');
    expect(canStaffRecord('2026-12-28', '2026-12-28')).toBe(true);
    expect(canStaffRecord('2026-12-28', '2026-12-30')).toBe(true);
    expect(canStaffRecord('2026-12-28', '2026-12-31')).toBe(false);
  });
  it('달이 바뀌면 다음 달 1일까지만 — 급여일은 5일', () => {
    expect(staffDeadline('2026-12-30')).toBe('2027-01-01');
    expect(staffDeadline('2026-12-31')).toBe('2027-01-01');
    expect(canStaffRecord('2026-12-31', '2027-01-02')).toBe(false);
    expect(staffDeadline('2027-01-01')).toBe('2027-01-03');
    expect(staffDeadline('2027-02-27')).toBe('2027-03-01');
  });
  it('앞날은 남기지 못한다', () => {
    expect(canStaffRecord('2026-12-30', '2026-12-29')).toBe(false);
  });
  it('오늘 남길 수 있는 날 — 1일에는 지난달 근무까지, 2일에는 이번 달 것만', () => {
    expect(recordableDates('2026-12-29')).toEqual(['2026-12-29', '2026-12-28', '2026-12-27']);
    expect(recordableDates('2027-01-01')).toEqual(['2027-01-01', '2026-12-31', '2026-12-30']);
    expect(recordableDates('2027-01-02')).toEqual(['2027-01-02', '2027-01-01']);
  });
  it('늦게 남긴 표시', () => {
    expect(lateLabel(daysLate('2026-12-28', '2026-12-28'))).toBe('');
    expect(lateLabel(daysLate('2026-12-28', '2026-12-29'))).toBe('하루 뒤 기록');
    expect(lateLabel(daysLate('2026-12-28', '2026-12-30'))).toBe('2일 뒤 기록');
  });
});

describe('근무 변동 — 실제 근무 계산', () => {
  const plan = { start: 420, end: 960 }; // 7–16
  it('추가근무는 끝을 늘린다', () => {
    expect(adjustedShift(plan, 'overtime', 90)).toEqual({ segment: { start: 420, end: 1050 }, off: false });
  });
  it('일찍 퇴근 · 늦게 출근 · 쉬었음', () => {
    expect(adjustedShift(plan, 'early', 60)).toEqual({ segment: { start: 420, end: 900 }, off: false });
    expect(adjustedShift(plan, 'late', 30)).toEqual({ segment: { start: 450, end: 960 }, off: false });
    expect(adjustedShift(plan, 'off', 0)).toEqual({ segment: null, off: true });
  });
  it('계획 없는 날의 추가근무는 시각을 받아야 한다', () => {
    expect(adjustedShift(null, 'overtime', 0)).toBe('근무한 시각을 넣어주세요.');
    expect(adjustedShift(null, 'overtime', 0, { start: 1080, end: 1200 })).toEqual({ segment: { start: 1080, end: 1200 }, off: false });
    expect(adjustedShift(null, 'overtime', 0, { start: 1080, end: 1090 })).toBe('시간은 30분 단위로 넣어주세요.');
    expect(adjustedShift(null, 'early', 30)).toBe('그날 근무가 없습니다.');
  });
  it('30분 단위가 아니거나 근무보다 길게 줄이면 막는다', () => {
    expect(typeof adjustedShift(plan, 'overtime', 20)).toBe('string');
    expect(typeof adjustedShift(plan, 'overtime', 0)).toBe('string');
    expect(typeof adjustedShift(plan, 'early', 540)).toBe('string');
    expect(typeof adjustedShift({ start: 1320, end: 1410 }, 'overtime', 60)).toBe('string');
  });
  it('늘고 줄어든 분', () => {
    expect(adjustDelta('overtime', 90, plan)).toBe(90);
    expect(adjustDelta('early', 60, plan)).toBe(-60);
    expect(adjustDelta('off', 0, plan)).toBe(-540);
  });
  it('문구', () => {
    expect(fmtDuration(90)).toBe('1시간 30분');
    expect(fmtDuration(30)).toBe('30분');
    expect(fmtDuration(120)).toBe('2시간');
    expect(changeText(plan, { segment: { start: 420, end: 1050 }, off: false })).toBe('계획 7:00–16:00 → 실제 7:00–17:30');
    expect(changeText(null, { segment: { start: 1080, end: 1200 }, off: false })).toBe('계획 없음 → 실제 18:00–20:00');
    expect(changeText(plan, { segment: null, off: true })).toBe('계획 7:00–16:00 → 쉬었음');
  });
});

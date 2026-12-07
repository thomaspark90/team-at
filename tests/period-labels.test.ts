import { describe, expect, it } from 'vitest';
import { periodLabels, periodTitles } from '@/lib/garden/period-labels';

describe('periodLabels', () => {
  it('월: 영문 3글자, 해가 바뀐 첫 칸만 연도', () => {
    expect(periodLabels(['2026-11', '2026-12', '2027-01', '2027-02'], 'month')).toEqual(['Nov', 'Dec', 'Jan 27', 'Feb']);
  });
  it('주: 그 주 월요일 날짜로 몇째 주·소속 달', () => {
    expect(periodLabels(['2026-11-23', '2026-12-01', '2026-12-08', '2026-12-29'], 'week')).toEqual(['W4(Nov)', 'W1(Dec)', 'W2(Dec)', 'W5(Dec)']);
  });
  it('일: 월.일', () => {
    expect(periodLabels(['2026-12-01'], 'day')).toEqual(['12.1']);
  });
  it('툴팁엔 날짜 범위', () => {
    expect(periodTitles(['2026-12-01'], 'week')).toEqual(['W1(Dec) · 12.1~12.7']);
    expect(periodTitles(['2027-01'], 'month')).toEqual(['Jan 2027']);
  });
});

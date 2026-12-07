import { describe, expect, it } from 'vitest';
import { clip, dodge, labelPriority, pickLabels, shortWon, textWidth } from '@/components/garden/sales-report/charts/line-layout';

describe('세일즈 선 그래프 배치', () => {
  it('우선순위: 끝 · 처음 · 최고 · 최저(0 제외) · extra · 나머지, 중복 없음', () => {
    expect(labelPriority([5, 0, 9, 2, 4], { all: true })).toEqual([4, 0, 2, 3, 1]);
    expect(labelPriority([5, 0, 9, 2, 4], { all: false, extra: [1] })).toEqual([4, 0, 2, 3, 1]);
    expect(labelPriority([5, 0, 9, 2, 4], { all: false })).toEqual([4, 0, 2, 3]);
    expect(labelPriority([], { all: true })).toEqual([]);
  });

  it('가로로 겹치는 라벨은 우선순위 낮은 쪽을 버린다', () => {
    const xs = [0, 10, 20, 30, 100];
    const w = xs.map(() => 20);
    const s = pickLabels(xs, w, [4, 0, 1, 2, 3], 4);
    expect(s.has(4) && s.has(0)).toBe(true);
    expect(s.has(1)).toBe(false); // 0과 10px 거리 < 24
    expect(s.has(2)).toBe(false); // 2 는 0과 24px 이상(20 ≥ 24? 아니오)
  });

  it('높이가 충분히 다르면 가로로 가까워도 둘 다 남긴다', () => {
    const xs = [0, 10];
    const w = [20, 20];
    expect(pickLabels(xs, w, [0, 1], 4).size).toBe(1);
    expect(pickLabels(xs, w, [0, 1], 4, [100, 40], 12).size).toBe(2);
    expect(pickLabels(xs, w, [0, 1], 4, [100, 95], 12).size).toBe(1);
  });

  it('세로 밀어내기: 최소 간격 유지, 범위 안, 입력 순서 보존', () => {
    const r = dodge([50, 52, 10], 12, 0, 100);
    expect(r[2]).toBe(10);
    expect(Math.abs(r[1] - r[0])).toBeGreaterThanOrEqual(12);
    const low = dodge([95, 96, 97], 10, 0, 100);
    expect(Math.max(...low)).toBeLessThanOrEqual(100);
    expect([...low].sort((a, b) => a - b)).toEqual([80, 90, 100]);
  });

  it('만 원 단위 짧은 표기', () => {
    expect(shortWon(0)).toBe('0');
    expect(shortWon(85_000)).toBe('8.5');
    expect(shortWon(1_234_567)).toBe('123');
    expect(shortWon(31_250_000)).toBe('3,125');
  });

  it('말줄임은 폭 안에 들어간다', () => {
    const c = clip('베이커리 · 케이크·디저트', 60);
    expect(c.endsWith('…')).toBe(true);
    expect(textWidth(c)).toBeLessThanOrEqual(60);
    expect(clip('커피', 60)).toBe('커피');
  });
});

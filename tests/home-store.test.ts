import { describe, expect, it } from 'vitest';
import { resolveHomeStore, type HomeStoreInput } from '@/lib/garden/home-store';
import type { Shift } from '@/lib/schedule/types';

const T = '2026-12-16';
const shift = (o: Partial<Shift>): Shift => ({ id: 1, date: T, store: 'pangyo', staffId: 1, kind: 'plan', start: 420, end: 960, isOff: false, ...o }) as Shift;
const run = (o: Partial<HomeStoreInput>) => resolveHomeStore({ deviceStores: [], assignedStores: [], primaryStore: null, shifts: [], isPublished: () => true, today: T, nowMin: 600, ...o });

describe('먼저 보여 줄 지점', () => {
  it('공용 기기는 그 기기의 지점이 가장 앞선다', () => {
    expect(run({ deviceStores: ['yangjae'], assignedStores: ['pangyo'], shifts: [shift({})] })).toBe('yangjae');
    expect(run({ deviceStores: ['yangjae', 'pangyo'] })).toBeNull();
  });
  it('오늘 근무 지점이 소속 지점보다 앞선다', () => {
    expect(run({ assignedStores: ['yangjae'], shifts: [shift({})] })).toBe('pangyo');
  });
  it('하루에 두 지점이면 지금 근무 중이거나 다음에 갈 지점, 다 끝났으면 마지막 지점', () => {
    const shifts = [shift({ id: 2, store: 'yangjae', start: 840, end: 1140 }), shift({ start: 420, end: 720 })];
    expect(run({ shifts, nowMin: 600 })).toBe('pangyo');
    expect(run({ shifts, nowMin: 720 })).toBe('yangjae');
    expect(run({ shifts, nowMin: 1300 })).toBe('yangjae');
  });
  it('배포 전 계획 · 쉬는 날 · 쉬었음으로 고친 근무는 치지 않는다', () => {
    expect(run({ shifts: [shift({})], isPublished: () => false })).toBeNull();
    expect(run({ shifts: [shift({ isOff: true, start: undefined, end: undefined })] })).toBeNull();
    expect(run({ shifts: [shift({}), shift({ id: 2, kind: 'actual', isOff: true, start: undefined, end: undefined })] })).toBeNull();
  });
  it('오늘 근무표에 없으면 주로 근무하는 지점 — 두 지점에서 일해도 같다', () => {
    const both = ['yangjae', 'pangyo'];
    expect(run({ assignedStores: both, primaryStore: 'pangyo' })).toBe('pangyo');
    expect(run({ assignedStores: both, primaryStore: 'pangyo', shifts: [shift({ date: '2026-12-18', store: 'yangjae' })] })).toBe('pangyo');
    expect(run({ assignedStores: both, primaryStore: 'pangyo', shifts: [shift({ store: 'yangjae' })] })).toBe('yangjae');
  });
  it('명부에 없는 계정은 배정 지점이 하나일 때만, 명부와 계정이 어긋나면 계정을 따른다', () => {
    expect(run({ assignedStores: ['yangjae'] })).toBe('yangjae');
    expect(run({ assignedStores: ['yangjae', 'pangyo'] })).toBeNull();
    expect(run({ assignedStores: ['yangjae'], primaryStore: 'pangyo' })).toBe('yangjae');
  });
});

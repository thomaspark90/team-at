import { describe, expect, it } from 'vitest';
import type { DripRecipe, PourStep } from '@/lib/types';
import { defaultStarts, fitStarts, shiftStarts, spread, startsOf, timelineOf, withStarts } from '@/lib/garden/pour-time';
import { withPourCount, withTotalWater } from '@/lib/garden/pour-count';
import { applyDraft, bump, draftOf, quickChanges, setPourCount } from '@/lib/garden/recipe-quick-edit';
import { recentDefaults } from '@/lib/garden/recent-defaults';
import { recipeChanges } from '@/lib/garden/recipe-store';

const plain: PourStep[] = [{ water: 35, label: '뜸' }, { water: 65, label: '1차' }, { water: 65, label: '2차' }, { water: 65, label: '3차' }];
const timed = withStarts(plain, [35, 70, 105]);
const recipe = (pours: PourStep[]) =>
  ({ beanKey: 'b', bean: 'B', brewType: 'hot', doseG: 17, waterG: 230, tempC: 92, grind: '', grindMesh: 7.8, totalTime: '2:50', notes: '', updatedAt: 'v1', pours }) as DripRecipe;

describe('푸어 시작 시각', () => {
  it('얹고 · 읽고 · 지운다', () => {
    expect(timed.map((p) => p.at)).toEqual(['0:00', '0:35', '1:10', '1:45']);
    expect(startsOf(timed)).toEqual([35, 70, 105]);
    expect(withStarts(timed, null)).toEqual(plain);
  });
  it('시각이 없거나 비었거나 순서가 뒤집히면 시간축을 그리지 않는다', () => {
    expect(timelineOf(plain, '2:50')).toBeNull();
    expect(timelineOf([timed[0], { ...timed[1], at: '' }], '2:50')).toBeNull();
    expect(timelineOf(withStarts(plain, [35, 30, 105]), '2:50')).toBeNull();
    expect(timelineOf(timed, '')).toBeNull();
    expect(timelineOf(timed, '1:45')).toBeNull(); // 마지막 푸어가 추출 시간 밖
    expect(timelineOf(timed, '2:50')).toEqual({ starts: [0, 35, 70, 105], total: 170 });
  });
  it('앞 차수를 옮기면 뒤 차수도 따라가고, 앞 차수 · 추출 시간은 넘지 못한다', () => {
    expect(shiftStarts([35, 70, 105], 0, 5, 170)).toEqual([40, 75, 110]);
    expect(shiftStarts([35, 70, 105], 1, -5, 170)).toEqual([35, 65, 100]);
    expect(shiftStarts([35, 40, 105], 1, -5, 170)).toBeNull();
    expect(shiftStarts([5, 70], 0, -5, 170)).toBeNull();
    expect(shiftStarts([35, 165], 0, 5, 170)).toBeNull();
  });
  it('횟수가 바뀌면 정해 둔 시각을 지키고, 추출 시간 안에 들어가게', () => {
    expect(fitStarts([35, 85, 125], 2, 170)).toEqual([35, 85]);
    expect(fitStarts([35, 85, 125], 4, 190)).toEqual([35, 85, 125, 165]);
    expect(fitStarts([35, 70, 105], 5, 180)).toEqual([35, 60, 85, 110, 135]); // 2:55 시작 · 3:00 끝이 되지 않게
    expect(fitStarts([35, 70, 105], 4, 170)).toEqual([35, 70, 105, 140]);
    expect(fitStarts([35, 70, 105], 5, 170)).toEqual([35, 60, 85, 110, 135]);
    for (let total = 120; total <= 270; total += 10)
      for (let n = 1; n <= 5; n++)
        for (const s of [defaultStarts(n, total), spread(total - 5, 35, n, total)]) {
          expect(s).toHaveLength(n);
          expect(s[0]).toBeGreaterThan(0);
          expect(s[n - 1]).toBeLessThan(total);
          expect(s.every((v, i) => i === 0 || v > s[i - 1])).toBe(true);
        }
  });
  it('물을 다시 나눠도 시각은 남는다', () => {
    expect(startsOf(withTotalWater(timed, 250))).toEqual([35, 70, 105]);
    expect(startsOf(withPourCount(timed, 5, 170))).toEqual([35, 60, 85, 110, 135]);
    expect(withPourCount(plain, 2).every((p) => !('at' in p))).toBe(true);
  });
});

describe('레시피 조절에서 시각 정하기', () => {
  const orig = draftOf(recipe(plain), 7.8);
  it('시각만 정하면 물량은 그대로, 바뀐 내용에 나온다', () => {
    const d = { ...orig, starts: [35, 70, 105] };
    expect(applyDraft(recipe(plain), d, orig).pours).toEqual(timed);
    expect(quickChanges(orig, d)).toEqual(['푸어 시각 없음 → 0:35 · 1:10 · 1:45']);
  });
  it('횟수 · 추출량을 같이 바꿔도 시각이 맞는다', () => {
    const o = draftOf(recipe(timed), 7.8);
    const d = bump(setPourCount(o, 5), o, 'waterG', 1);
    const pours = applyDraft(recipe(timed), d, o).pours!;
    expect(startsOf(pours)).toEqual([35, 60, 85, 110, 135]);
    expect(pours.reduce((a, p) => a + p.water, 0)).toBe(235);
  });
  it('추출 시간은 마지막 푸어 시작 아래로 줄지 않는다', () => {
    const o = draftOf({ ...recipe(withStarts(plain, [35, 70, 125])), totalTime: '2:10' }, 7.8);
    expect(bump(o, o, 'timeSec', -1).timeSec).toBe(130);
  });
  it('수정 이력에 시각 변경이 남는다', () => {
    expect(recipeChanges(recipe(timed), recipe(withStarts(plain, [35, 70, 110])))).toEqual(['3차 시작 1:45→1:50']);
  });
  it('새 레시피 기본값 — 정해 둔 시각을 이어받고, 없으면 비운다', () => {
    expect(startsOf(recentDefaults([recipe(timed), recipe(plain)], 'hot', 'yangjae')!.pours)).toEqual([35, 70, 105]);
    expect(startsOf(recentDefaults([recipe(plain)], 'hot', 'yangjae')!.pours)).toBeNull();
  });
});

import { describe, it, expect } from 'vitest';
import { baseBeanKey, beanKeyOf, lotForNewPurchase, lotLabeler, lotSuffix, previousLotRecipe } from '@/lib/garden/lots';
import { applyArchive, isBeanArchived } from '@/lib/garden/bean-groups';
import { starterRecipe } from '@/lib/garden/starter-recipe';
import type { DripRecipe } from '@/lib/types';

const p = (bean: string, orderDate: string, lot?: string) => ({ bean, orderDate, lot, createdAt: `${orderDate}T01:00:00Z` });
const recipe = (beanKey: string, over: Partial<DripRecipe> = {}): DripRecipe => ({
  beanKey, bean: 'A', brewType: 'hot', doseG: 19, waterG: 230, pours: [{ water: 30, label: '뜸' }, { water: 200, label: '1차' }],
  tempC: 88, grind: '', grindMesh: 7.6, totalTime: '3:10', notes: '', updatedAt: '2026-11-25T00:00:00Z', ...over,
});

describe('발주분(lot)', () => {
  it('첫 발주는 lot 없음 — 키는 원두 키 그대로', () => {
    expect(lotForNewPurchase([], p('에티오피아 A', '2026-11-09'))).toBeUndefined();
    expect(beanKeyOf({ bean: ' 에티오피아  A ' })).toBe('에티오피아 a');
  });
  it('발주일이 다른 재발주는 새 발주분, 같은 날이면 그 발주분에 합친다', () => {
    const first = p('에티오피아 A', '2026-11-09');
    expect(lotForNewPurchase([first], p('에티오피아 a', '2026-11-27'))).toBe('2026-11-27');
    expect(lotForNewPurchase([first], p('에티오피아 A', '2026-11-09'))).toBeUndefined();
    const second = p('에티오피아 A', '2026-11-27', '2026-11-27');
    expect(lotForNewPurchase([first, second], p('에티오피아 A', '2026-11-27'))).toBe('2026-11-27');
    expect(lotForNewPurchase([first, second], p('다른 원두', '2026-11-27'))).toBeUndefined();
  });
  it('키 왕복 — 발주분 키에서 원두 키를 되찾는다', () => {
    const k = beanKeyOf({ bean: '에티오피아 A', lot: '2026-11-27' });
    expect(k).toBe('에티오피아 a@2026-11-27');
    expect(baseBeanKey(k)).toBe('에티오피아 a');
    expect(baseBeanKey('메일@주소 원두')).toBe('메일@주소 원두');
  });
  it('접미사 — 로스팅일, 수령 전이면 발주일. 한 줄뿐이면 붙이지 않는다', () => {
    expect(lotSuffix({ roastDate: '2026-11-10', orderDate: '2026-11-09', createdAt: '' })).toBe('11.10');
    expect(lotSuffix({ orderDate: '2026-11-27', createdAt: '' })).toBe('발주 11.27');
    const one = lotLabeler(['a']);
    expect(one('a', 'A', { roastDate: '2026-11-10', createdAt: '' })).toBe('A');
    const two = lotLabeler(['a', 'a@2026-11-27', 'b']);
    expect(two('a', 'A', { roastDate: '2026-11-10', createdAt: '' })).toBe('A · 11.10');
    expect(two('a@2026-11-27', 'A', { orderDate: '2026-11-27', createdAt: '' })).toBe('A · 발주 11.27');
    expect(two('b', 'B', { roastDate: '2026-11-10', createdAt: '' })).toBe('B');
  });
  it('재발주분의 레시피 시작값은 이전 발주분 레시피 — 다른 원두 · 자기 자신은 쓰지 않는다', () => {
    const recipes = [recipe('a'), recipe('b', { doseG: 30 })];
    expect(previousLotRecipe(recipes, 'a@2026-11-27', 'hot', 'yangjae')?.recipe.beanKey).toBe('a');
    expect(previousLotRecipe(recipes, 'a', 'hot', 'yangjae')).toBeNull();
    expect(previousLotRecipe(recipes, 'a@2026-11-27', 'ice', 'yangjae')).toBeNull();
    const s = starterRecipe({ recipes, grinderProfiles: {}, beanKey: 'a@2026-11-27', bean: 'A', brewType: 'hot', store: 'yangjae' });
    expect(s).toMatchObject({ beanKey: 'a@2026-11-27', doseG: 19, grindMesh: 7.6, tempC: 88, totalTime: '3:10', updatedAt: '' });
  });
});

describe('지점별 품절', () => {
  const now = '2026-11-29T00:00:00Z';
  it('한 지점의 품절은 다른 지점을 내리지 않는다', () => {
    const m = { beanKey: 'a', bean: 'A', tasting: '', updatedAt: '', ...applyArchive(undefined, true, 'pangyo', now) };
    expect(isBeanArchived(m, undefined, 'pangyo')).toBe(true);
    expect(isBeanArchived(m, undefined, 'yangjae')).toBe(false);
    expect(isBeanArchived(m, undefined)).toBe(false); // 지점을 안 주면 '모든 지점에서 내려갔는지'
    const both = { ...m, ...applyArchive(m, true, 'yangjae', now) };
    expect(isBeanArchived(both, undefined)).toBe(true);
  });
  it('공통 보관(옛 기록)에서 한 지점만 되돌리면 나머지 지점은 품절로 남는다', () => {
    const old = { beanKey: 'a', bean: 'A', tasting: '', updatedAt: '', archivedAt: '2026-11-27T00:35:15Z' };
    const m = { ...old, ...applyArchive(old, false, 'yangjae', now) };
    expect(isBeanArchived(m, undefined, 'yangjae')).toBe(false);
    expect(isBeanArchived(m, undefined, 'pangyo')).toBe(true);
  });
  it('지점 없이 오면 예전처럼 두 지점 공통', () => {
    const m = { beanKey: 'a', bean: 'A', tasting: '', updatedAt: '', ...applyArchive(undefined, true, undefined, now) };
    expect(isBeanArchived(m, undefined, 'yangjae')).toBe(true);
    expect(isBeanArchived(m, undefined, 'pangyo')).toBe(true);
  });
});

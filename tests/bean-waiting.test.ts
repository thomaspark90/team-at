import { describe, it, expect } from 'vitest';
import { addWaitingStores, storesNewlyShowingBean } from '@/lib/garden/bean-waiting';
import type { BeanMeta, DripRecipe } from '@/lib/types';

const rec = (beanKey: string, brewType: 'hot' | 'ice', store?: 'pangyo'): DripRecipe =>
  ({ beanKey, bean: beanKey, brewType, ...(store ? { store } : {}), updatedAt: '2026-11-29T00:00:00.000Z' }) as DripRecipe;

describe('레시피를 만들어도 판매 대기 유지', () => {
  it('레시피가 없던 원두에 양재천 레시피를 처음 만들면 두 지점 모두 대기 — 판교는 양재천 레시피를 대신 보여주므로', () => {
    expect(storesNewlyShowingBean([rec('other', 'hot')], rec('a', 'hot'))).toEqual(['pangyo', 'yangjae']);
  });
  it('판교 레시피를 처음 만들면 판교만 대기', () => {
    expect(storesNewlyShowingBean([], rec('a', 'hot', 'pangyo'))).toEqual(['pangyo']);
  });
  it('판교에만 있던 원두에 양재천 레시피를 만들면 양재천만 대기', () => {
    expect(storesNewlyShowingBean([rec('a', 'hot', 'pangyo')], rec('a', 'hot'))).toEqual(['yangjae']);
  });
  it('이미 레시피가 있는 원두는 건드리지 않는다 — 반대 타입 추가 · 수정 · 판교 레시피 따로 만들기', () => {
    const before = [rec('a', 'hot')];
    expect(storesNewlyShowingBean(before, rec('a', 'ice'))).toEqual([]);
    expect(storesNewlyShowingBean(before, rec('a', 'hot'))).toEqual([]);
    expect(storesNewlyShowingBean(before, rec('a', 'ice', 'pangyo'))).toEqual([]);
  });
  it('메타가 없던 원두는 새로 만들고, 있던 원두는 다른 값을 그대로 둔 채 지점만 더한다', () => {
    const metas: BeanMeta[] = [{ beanKey: 'b', bean: 'B', tasting: '자두', waitingStores: ['pangyo'], updatedAt: 'x' }];
    const made = addWaitingStores(metas, 'a', 'A', ['yangjae', 'pangyo']);
    expect(made.find((m) => m.beanKey === 'a')?.waitingStores).toEqual(['yangjae', 'pangyo']);
    const merged = addWaitingStores(metas, 'b', 'B', ['yangjae', 'pangyo']);
    expect(merged[0]).toMatchObject({ tasting: '자두', waitingStores: ['pangyo', 'yangjae'], updatedAt: 'x' });
    expect(addWaitingStores(metas, 'b', 'B', [])).toBe(metas);
  });
});

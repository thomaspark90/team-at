import { describe, expect, it } from 'vitest';
import {
  cleanLines,
  costLines,
  costRate,
  costVariant,
  differs,
  indexIngredients,
  priceWithVat,
  rateVerdict,
  suggestedRange,
  takeoutPrice,
  toBaseQty,
  unitPrice,
  usableUnits,
} from '@/lib/menu-cost/calc';
import type { Ingredient, PackSet } from '@/lib/menu-cost/types';

// 메뉴 원가 계산 — 금액은 원, VAT 포함 기준. 여기가 틀리면 원가율이 조용히 틀어진다.

const ing = (over: Partial<Ingredient> & Pick<Ingredient, 'id' | 'name'>): Ingredient => ({
  kind: 'buy',
  price: 0,
  vatIncluded: true,
  packQty: 1000,
  packUnit: 'g',
  gPerMl: null,
  yieldRate: 1,
  priceDate: null,
  lines: [],
  reorderItemId: null,
  note: '',
  updatedAt: '2026-12-22T00:00:00.000Z',
  updatedByName: null,
  ...over,
});

const milk = ing({ id: 1, name: '우유', price: 2800, packQty: 1000, packUnit: 'ml' }); // 1ml = 2.8원
const beans = ing({ id: 2, name: '에스프레소 원두', price: 30000, packQty: 1000, packUnit: 'g' }); // 1g = 30원
const sugar = ing({ id: 3, name: '설탕', price: 2000, packQty: 1000, packUnit: 'g' }); // 1g = 2원
const water = ing({ id: 4, name: '물', price: 0, packQty: 1000, packUnit: 'ml' });
const cup = ing({ id: 5, name: '14oz 컵', price: 50000, packQty: 1000, packUnit: 'ea' }); // 1개 = 50원
const lid = ing({ id: 6, name: '뚜껑', price: 20000, packQty: 1000, packUnit: 'ea' }); // 1개 = 20원
// 설탕 1,000g + 물 1,000ml 를 끓여 1,600ml — 재료비 2,000원 ÷ 1,600ml = 1.25원/ml
const syrup = ing({
  id: 7,
  name: '수제 시럽',
  kind: 'make',
  packQty: 1600,
  packUnit: 'ml',
  lines: [
    { ingredientId: 3, qty: 1000, unit: 'g' },
    { ingredientId: 4, qty: 1000, unit: 'ml' },
  ],
});
const all = [milk, beans, sugar, water, cup, lid, syrup];
const byId = indexIngredients(all);

describe('단가', () => {
  it('구매가 ÷ 구매 용량', () => {
    expect(unitPrice(milk, byId)).toEqual({ ok: true, value: 2.8 });
    expect(unitPrice(cup, byId)).toEqual({ ok: true, value: 50 });
  });

  it('VAT 별도 구매가는 10% 를 더해 VAT 포함으로 맞춘다', () => {
    const net = ing({ id: 10, name: '퓨레', price: 10000, vatIncluded: false, packQty: 1000 });
    expect(priceWithVat(net)).toBeCloseTo(11000);
    const p = unitPrice(net, byId);
    expect(p.ok && p.value).toBeCloseTo(11); // 11,000 ÷ 1,000g
  });

  it('수율이 낮으면 단가가 오른다 — 산 양의 70% 만 쓸 수 있으면 ÷ 0.7', () => {
    const fruit = ing({ id: 11, name: '레몬', price: 7000, packQty: 1000, yieldRate: 0.7 });
    const p = unitPrice(fruit, byId);
    expect(p.ok && p.value).toBeCloseTo(10); // 7,000 ÷ (1,000 × 0.7)
  });

  it('만드는 재료 = 들어간 재료비 합 ÷ 완성량', () => {
    const p = unitPrice(syrup, byId);
    expect(p.ok && p.value).toBeCloseTo(1.25);
  });

  it('만드는 재료의 수율도 반영한다 — 완성 1,600ml 중 옮기며 5% 를 잃으면 ÷ 0.95', () => {
    const p = unitPrice({ ...syrup, yieldRate: 0.95 }, byId);
    expect(p.ok && p.value).toBeCloseTo(2000 / (1600 * 0.95));
  });

  it('만드는 재료 안에 만드는 재료는 넣을 수 없다(깊이 1단)', () => {
    const nested = ing({ id: 12, name: '베이스', kind: 'make', packQty: 500, packUnit: 'ml', lines: [{ ingredientId: 7, qty: 100, unit: 'ml' }] });
    const p = unitPrice(nested, indexIngredients([...all, nested]));
    expect(p.ok).toBe(false);
  });

  it('레시피가 빈 만드는 재료는 0원으로 치지 않고 문제로 알린다', () => {
    expect(unitPrice({ ...syrup, lines: [] }, byId).ok).toBe(false);
  });
});

describe('단위 환산', () => {
  it('같은 단위는 그대로', () => {
    expect(toBaseQty(200, 'ml', milk)).toBe(200);
  });

  it('환산값이 없으면 g ↔ ml 를 1:1 로 치지 않는다', () => {
    expect(toBaseQty(15, 'ml', sugar)).toBeNull();
    expect(usableUnits(sugar)).toEqual(['g']);
  });

  it('환산값(1ml = 1.3g)이 있으면 양쪽으로 바꾼다', () => {
    const bought = ing({ id: 13, name: '바닐라 시럽', price: 13000, packQty: 1300, packUnit: 'g', gPerMl: 1.3 }); // 1g = 10원
    expect(toBaseQty(10, 'ml', bought)).toBeCloseTo(13); // 10ml = 13g
    expect(usableUnits(bought)).toEqual(['g', 'ml']);
    const r = costLines([{ ingredientId: 13, qty: 10, unit: 'ml' }], indexIngredients([bought]));
    expect(r.problems).toEqual([]);
    expect(r.lines[0].cost).toBeCloseTo(130); // 13g × 10원. 환산을 빼먹으면 100원으로 약 23% 낮게 나온다
    const ml = ing({ id: 14, name: '연유', price: 5000, packQty: 500, packUnit: 'ml', gPerMl: 1.25 });
    expect(toBaseQty(25, 'g', ml)).toBeCloseTo(20); // 25g = 20ml
  });

  it('개 단위 재료는 g · ml 로 적을 수 없다', () => {
    expect(toBaseQty(10, 'g', cup)).toBeNull();
    expect(toBaseQty(1, 'ea', milk)).toBeNull();
    const r = costLines([{ ingredientId: 5, qty: 10, unit: 'g' }], byId);
    expect(r.lines).toEqual([]);
    expect(r.problems).toHaveLength(1);
  });

  it('환산값이 없는 줄은 금액에서 빠지고 문제 문구에 재료 이름이 나온다', () => {
    const r = costLines([{ ingredientId: 3, qty: 15, unit: 'ml' }], byId);
    expect(r.lines).toEqual([]);
    expect(r.problems[0]).toContain('설탕');
    expect(r.problems[0]).toContain('환산값');
  });
});

describe('변형 재료비', () => {
  const packSet: PackSet = {
    id: 1,
    name: 'ICE 포장',
    lines: [
      { ingredientId: 5, qty: 1, unit: 'ea' },
      { ingredientId: 6, qty: 1, unit: 'ea' },
    ],
  };
  const latte = [
    { ingredientId: 2, qty: 18, unit: 'g' as const }, // 540원
    { ingredientId: 1, qty: 200, unit: 'ml' as const }, // 560원
    { ingredientId: 7, qty: 20, unit: 'ml' as const }, // 25원
    { ingredientId: 4, qty: 100, unit: 'ml' as const }, // 0원
  ];

  it('매장 기준 = 레시피 합, 포장 기준 = 매장 기준 + 포장 세트', () => {
    const c = costVariant({ lines: latte, packSet, yieldCount: 1 }, byId);
    expect(c.problems).toEqual([]);
    expect(c.costStore).toBeCloseTo(1125); // 540 + 560 + 25 + 0
    expect(c.costTakeout).toBeCloseTo(1195); // + 컵 50 + 뚜껑 20
    expect(c.detail.lines.map((l) => Math.round(l.cost))).toEqual([540, 560, 25, 0]);
    expect(c.detail.packSetName).toBe('ICE 포장');
  });

  it('포장 세트가 없으면 두 값이 같다', () => {
    const c = costVariant({ lines: latte, packSet: null, yieldCount: 1 }, byId);
    expect(c.costTakeout).toBeCloseTo(c.costStore);
  });

  it('한 판에 12개 — 레시피는 12 로 나누고 포장은 한 개마다 붙는다', () => {
    const batch = [{ ingredientId: 3, qty: 600, unit: 'g' as const }]; // 1,200원
    const c = costVariant({ lines: batch, packSet, yieldCount: 12 }, byId);
    expect(c.costStore).toBeCloseTo(100); // 1,200 ÷ 12
    expect(c.costTakeout).toBeCloseTo(170); // 100 + 70
  });

  it('물 · 얼음 같은 0원 재료도 레시피 줄로 남는다', () => {
    const c = costVariant({ lines: [{ ingredientId: 4, qty: 150, unit: 'ml' }], packSet: null, yieldCount: 1 }, byId);
    expect(c.detail.lines).toHaveLength(1);
    expect(c.costStore).toBe(0);
  });

  it('지워진 재료는 문제로 알린다', () => {
    const c = costVariant({ lines: [{ ingredientId: 999, qty: 1, unit: 'g' }], packSet: null, yieldCount: 1 }, byId);
    expect(c.problems).toHaveLength(1);
  });
});

describe('원가율 · 권장 판매가', () => {
  it('원가율 = 재료비 ÷ 판매가, 판매가가 없으면 null', () => {
    expect(costRate(1195, 5500)).toBeCloseTo(0.2173, 3);
    expect(costRate(1195, null)).toBeNull();
    expect(costRate(1195, 0)).toBeNull();
  });

  it('권장 판매가 — 목표 25~35% 면 재료비 ÷ 0.35 ~ ÷ 0.25 를 500원 단위로 올린다', () => {
    const s = { targetMin: 0.25, targetMax: 0.35, takeoutDiscount: 0 };
    expect(suggestedRange(1195, s)).toEqual({ low: 3500, high: 5000 }); // 3,414 → 3,500 · 4,780 → 5,000
    expect(suggestedRange(1195, { targetMin: null, targetMax: null, takeoutDiscount: 0 })).toBeNull();
    expect(suggestedRange(0, s)).toBeNull();
  });

  it('포장 판매가 = 매장 판매가 − 포장 할인, 매장과 포장 원가율은 따로 낸다', () => {
    expect(takeoutPrice(7000, 500)).toBe(6500);
    expect(takeoutPrice(7000, 0)).toBe(7000);
    expect(takeoutPrice(null, 500)).toBeNull();
    expect(takeoutPrice(300, 500)).toBe(0);
    // 매장: 포장 용기 값이 안 들어간 재료비 ÷ 매장 판매가 / 포장: 용기 포함 재료비 ÷ 포장 판매가
    expect(costRate(650.66, 7000)).toBeCloseTo(0.093, 3);
    expect(costRate(950.66, takeoutPrice(7000, 500))).toBeCloseTo(0.1463, 3);
  });

  it('권장 판매가는 매장 기준 — 포장 판매가로 목표를 맞추고 포장 할인을 더한다', () => {
    // 1,195 ÷ 0.35 = 3,414 → +500 = 3,914 → 4,000 / 1,195 ÷ 0.25 = 4,780 → +500 = 5,280 → 5,500
    expect(suggestedRange(1195, { targetMin: 0.25, targetMax: 0.35, takeoutDiscount: 500 })).toEqual({ low: 4000, high: 5500 });
  });

  it('목표 범위 판정', () => {
    const s = { targetMin: 0.25, targetMax: 0.35, takeoutDiscount: 0 };
    expect(rateVerdict(0.3, s)).toBe('in');
    expect(rateVerdict(0.4, s)).toBe('over');
    expect(rateVerdict(0.2, s)).toBe('under');
    expect(rateVerdict(null, s)).toBeNull();
    expect(rateVerdict(0.3, { targetMin: null, targetMax: null, takeoutDiscount: 0 })).toBeNull();
  });

  it('저장본과 지금 값 — 1원 미만 차이는 같은 것으로 본다', () => {
    expect(differs(1195, 1195.4)).toBe(false);
    expect(differs(1195, 1255)).toBe(true);
  });
});

describe('레시피 입력 정리', () => {
  it('모양이 맞으면 그대로', () => {
    expect(cleanLines([{ ingredientId: 1, qty: '200', unit: 'ml' }])).toEqual([{ ingredientId: 1, qty: 200, unit: 'ml' }]);
  });

  it('틀린 줄은 조용히 버리지 않고 오류 문구를 낸다', () => {
    expect(typeof cleanLines([{ ingredientId: 1, qty: -1, unit: 'ml' }])).toBe('string');
    expect(typeof cleanLines([{ ingredientId: 1, qty: 1, unit: '펌프' }])).toBe('string');
    expect(typeof cleanLines([{ qty: 1, unit: 'g' }])).toBe('string');
    expect(typeof cleanLines('x')).toBe('string');
  });
});

// 권한 등록 — 탭 키가 레지스트리에 있어야 미들웨어 · 권한 표에 들어온다.
import { GARDEN_NAV, SIMPLE_ACCOUNT_TABS, tabForPath } from '@/lib/garden/tabs';
import { sectionsForApiPath } from '@/lib/access/sections';

describe('메뉴 원가 권한 등록', () => {
  it('탭 키 menucost · 주소 /garden/menu-cost · 발주 옆', () => {
    expect(tabForPath('/garden/menu-cost')?.key).toBe('menucost');
    const labels = GARDEN_NAV.map((e) => e.label);
    expect(labels.indexOf('메뉴 원가')).toBe(labels.indexOf('발주') + 1);
  });

  it('재료 구매가가 보이므로 간편 계정 기본 탭에는 없다', () => {
    expect(SIMPLE_ACCOUNT_TABS).not.toContain('menucost');
  });

  it('API 는 가든 섹션으로 묶인다', () => {
    expect(sectionsForApiPath('/api/garden-menu-cost/variants')).toEqual(['garden']);
  });
});

import { describe, expect, it } from 'vitest';
import { ROAST_SECTIONS, ROAST_SOURCES } from '@/lib/garden/roasting/content';
import { ROAST_FIGURES } from '@/lib/garden/roasting/figures';
import { GARDEN_NAV, GARDEN_TABS, SIMPLE_ACCOUNT_TABS, tabForPath } from '@/lib/garden/tabs';

describe('로스팅 교육 화면', () => {
  const blocks = ROAST_SECTIONS.flatMap((s) => s.blocks);

  it('출처는 겹치지 않는 https 링크다', () => {
    const urls = ROAST_SOURCES.map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const s of ROAST_SOURCES) {
      expect(s.url.startsWith('https://')).toBe(true);
      expect(s.label.length).toBeGreaterThan(0);
    }
  });

  it('본문의 인용 번호는 모두 출처 목록에 있고, 안 쓰인 출처가 없다', () => {
    const cited = blocks.flatMap((b) => (b.type === 'p' ? b.segs.flatMap((s) => (typeof s !== 'string' && 'cite' in s ? [s.cite] : [])) : []));
    for (const n of cited) expect(ROAST_SOURCES[n - 1]).toBeDefined();
    expect(new Set(cited).size).toBe(ROAST_SOURCES.length);
  });

  it('그림 블록은 있는 그림만 가리킨다', () => {
    const figs = blocks.flatMap((b) => (b.type === 'fig' ? [b.index] : []));
    expect(figs).toEqual(ROAST_FIGURES.map((_, i) => i));
  });

  it('표는 머리글과 칸 수가 맞는다', () => {
    for (const b of blocks) if (b.type === 'table') for (const r of b.rows) expect(r.length).toBe(b.head.length);
  });

  it('교육 묶음의 탭이고 간편 계정 기본 탭이다', () => {
    expect(tabForPath('/garden/roasting')?.key).toBe('roasting');
    expect(GARDEN_TABS.filter((t) => t.key === 'roasting')).toHaveLength(1);
    expect(GARDEN_NAV.find((e) => e.label === '교육')?.hidden).toContain('roasting');
    expect(SIMPLE_ACCOUNT_TABS).toContain('roasting');
  });
});

import { describe, expect, it } from 'vitest';
import { GARDEN_NAV, GARDEN_TABS, tabForPath } from '@/lib/garden/tabs';
import { NO_PENDING, PEOPLE_TABS, pendingTotal } from '@/lib/schedule/people';

describe('인사 메뉴', () => {
  it('권한 키와 주소는 예전 그대로다 — 저장된 권한과 메일 링크가 끊기지 않게', () => {
    expect(GARDEN_TABS.find((t) => t.key === 'schedule')).toMatchObject({ href: '/garden/schedule', label: '인사' });
    expect(GARDEN_NAV.filter((e) => e.keys.includes('schedule'))).toHaveLength(1);
  });
  it('탭 화면은 모두 같은 권한 아래에 있다', () => {
    for (const t of PEOPLE_TABS) expect(tabForPath(t.href)?.key).toBe('schedule');
  });
  it('메뉴 숫자는 탭 숫자의 합이고, 모든 신청이 어느 탭엔가 잡힌다', () => {
    expect(pendingTotal({ editor: true, signups: 1, leaves: 2, swaps: 4 })).toBe(7);
    expect(pendingTotal(NO_PENDING)).toBe(0);
  });
});

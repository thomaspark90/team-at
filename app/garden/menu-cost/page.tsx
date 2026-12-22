'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import MenuCostManager from '@/components/garden/menu-cost/MenuCostManager';

// 메뉴 원가 — 출시 전 메뉴의 레시피 · 잔당 재료비 · 원가율. 가든 탭 menucost(API 가 강제). 금액은 원, VAT 포함 기준.
export default function GardenMenuCostPage() {
  return (
    <PageShell nav={<GardenNav />} title="메뉴 원가" subtitle="금액은 원, VAT 포함 기준입니다.">
      <MenuCostManager />
    </PageShell>
  );
}

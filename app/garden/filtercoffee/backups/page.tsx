'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import GardenBackups from '@/components/garden/GardenBackups';
import CloseLink from '@/components/nav/CloseLink';

// 필터커피 타임머신 — 주간 백업에서 지운 원두 기록을 되살린다(2026-12-10). 접근은 경로상 '필터커피(recipes)' 탭.
export default function GardenBackupsPage() {
  return (
    <PageShell nav={<GardenNav />}>
      <div className="min-w-0">
        <div className="flex justify-end"><CloseLink href="/garden/filtercoffee" label="필터커피로 돌아가기" /></div>
        <GardenBackups />
      </div>
    </PageShell>
  );
}

'use client';

import Link from 'next/link';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistOverview from '@/components/garden/checklist/ChecklistOverview';

// 체크리스트 현황 — 날짜별 완수율(주 · 월)과 그날 항목. 읽기 전용, 체크리스트 탭이 있으면 누구나 본다.
export default function GardenChecklistOverviewPage() {
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 현황"
      actions={<Link href="/garden/checklist" className="text-body text-muted-foreground">‹ 체크리스트로</Link>}
    >
      <ChecklistOverview />
    </PageShell>
  );
}

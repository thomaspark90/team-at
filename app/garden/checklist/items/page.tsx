'use client';

import Link from 'next/link';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistItemManager from '@/components/garden/checklist/ChecklistItemManager';

// 체크리스트 항목 관리 — 오픈·미들·마감 항목 추가·삭제·순서·사진 필수·보관. 운영진(전 지점)과 지점별 '체크리스트 관리' 담당(API 가 강제).
export default function GardenChecklistItemsPage() {
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 항목 관리"
      subtitle="바꾼 내용은 바로 저장되고 오늘 체크리스트부터 적용됩니다. 이미 제출된 기록은 바뀌지 않습니다."
      actions={<Link href="/garden/checklist" className="text-body text-muted-foreground">‹ 체크리스트로</Link>}
    >
      <ChecklistItemManager />
    </PageShell>
  );
}

'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ChecklistItemManager from '@/components/garden/checklist/ChecklistItemManager';
import CloseLink from '@/components/nav/CloseLink';

// 체크리스트 설정(구 항목 관리, 2026-12-11 이름 변경) — 오픈·미들·마감 항목 추가·삭제·순서·사진 필수·보관. 운영진(전 지점)과 지점별 '체크리스트 관리' 담당(API 가 강제).
export default function GardenChecklistItemsPage() {
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 설정"
      subtitle="바꾼 내용은 바로 저장되고 오늘 체크리스트부터 적용됩니다. 이미 제출된 기록은 바뀌지 않습니다."
      actions={<CloseLink href="/garden/checklist" label="체크리스트로 돌아가기" />}
    >
      <ChecklistItemManager />
    </PageShell>
  );
}

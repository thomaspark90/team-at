'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import NametagManage from '@/components/garden/nametags/NametagManage';
import CloseLink from '@/components/nav/CloseLink';

// 네임택 인쇄·메뉴 관리 — '네임택 인쇄·메뉴 관리' 탭 권한이 있는 계정(API 가 강제).
export default function GardenNametagsManagePage() {
  return (
    <PageShell
      nav={<GardenNav />}
      title="네임택 인쇄·메뉴 관리"
      subtitle="요청된 네임택을 일러스트 A4 문서로 만들고, 메뉴 목록을 고칩니다."
      actions={<CloseLink href="/garden/nametags" label="네임택으로 돌아가기" />}
    >
      <NametagManage />
    </PageShell>
  );
}

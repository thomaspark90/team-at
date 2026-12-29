'use client';

import { useEffect, useState } from 'react';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import ManageLock from '@/components/garden/checklist/ManageLock';
import NotifySettings from '@/components/NotifySettings';
import ChecklistItemManager from '@/components/garden/checklist/ChecklistItemManager';
import PeriodManager from '@/components/garden/checklist/PeriodManager';
import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { hasPeriod, isPeriod, type Period } from '@/lib/checklist/period';
import { SUBMIT_ALERT_TEST } from '@/lib/checklist/submit-alert';
import { useInitialStore } from '@/lib/garden/home-store-client';
import type { StoreId } from '@/lib/types';

// 체크리스트 설정(구 항목 관리, 2026-12-11 이름 변경) — 조 · 파트 · 기한과 업무 추가·삭제·시간·사진 필수·보관. 운영진(전 지점)과 지점별 '체크리스트 관리' 담당(API 가 강제). 공용 태블릿은 4자리로 연 동안에만(ManageLock).
// 지점은 거의 안 바꾸는 값이라 제목 오른쪽의 작은 드롭다운으로 둔다(맡은 지점이 둘 이상일 때만 보인다).
export default function GardenChecklistItemsPage() {
  const { store, setStore, ready } = useInitialStore('pangyo');
  const [stores, setStores] = useState<StoreId[]>([]);
  // 오늘 · 주간 · 월간(2026-12-16) — 체크 화면 하단 바와 같은 순서. 쓰는 지점에서만 보인다
  const [tab, setTab] = useState<'today' | Period>('today');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const asked = q.get('period');
    if (isPeriod(asked)) setTab(asked);
    setAdding(q.get('add') === '1'); // 체크 화면의 「업무 추가」로 들어오면 입력 시트를 바로 연다
  }, []);
  const periods = stores.includes(store) && hasPeriod(store);
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 설정"
      close={{ href: '/garden/checklist', label: '체크리스트로 돌아가기', plain: true }}
      actions={<StoreDropdown value={store} onChange={setStore} stores={stores} />}
    >
      <ManageLock>
      {/* 제출 알림 켜기(2026-12-15) — 이 화면에 들어오는 사람(운영진 · 관리 담당)이 곧 받는 사람이다. 관리 지점을 확인한 뒤에만 보인다 */}
      {stores.length > 0 && (
        <section className="mb-8">
          <h2 className="m-0 text-body">오픈 · 마감 제출 알림</h2>
          <p className="m-0 mt-0.5 text-caption text-muted-foreground">{SUBMIT_ALERT_TEST ? '시험 중이라 지금은 대표에게만 갑니다.' : '제출되면 앱 푸시로 알려 드립니다. 받을 기기마다 한 번씩 켜 주세요.'}</p>
          <NotifySettings variant="requester" bare />
        </section>
      )}
      {periods && (
        <div className="mb-6">
          <UnderlineTabs<'today' | Period>
            ariaLabel="업무 종류"
            items={[
              { id: 'today', label: '오늘' },
              { id: 'week', label: '주간' },
              { id: 'month', label: '월간' },
            ]}
            value={tab}
            onSelect={(t) => {
              setAdding(false);
              setTab(t);
            }}
          />
        </div>
      )}
      {!ready ? null : periods && tab !== 'today' ? <PeriodManager store={store} period={tab} onPeriod={setTab} startAdding={adding} /> : <ChecklistItemManager store={store} onStore={setStore} onManageStores={setStores} />}
      </ManageLock>
    </PageShell>
  );
}

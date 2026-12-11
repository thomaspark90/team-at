'use client';

import { useState } from 'react';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import Chevron from '@/components/garden/checklist/Chevron';
import ChecklistItemManager from '@/components/garden/checklist/ChecklistItemManager';
import { STORES, type StoreId } from '@/lib/types';

// 체크리스트 설정(구 항목 관리, 2026-12-11 이름 변경) — 조 · 탭 · 기한과 업무 추가·삭제·순서·사진 필수·보관. 운영진(전 지점)과 지점별 '체크리스트 관리' 담당(API 가 강제).
// 지점은 거의 안 바꾸는 값이라 제목 오른쪽의 작은 드롭다운으로 둔다(맡은 지점이 둘 이상일 때만 보인다).
export default function GardenChecklistItemsPage() {
  const [store, setStore] = useState<StoreId>('pangyo');
  const [stores, setStores] = useState<StoreId[]>([]);
  return (
    <PageShell
      nav={<GardenNav />}
      title="체크리스트 설정"
      close={{ href: '/garden/checklist', label: '체크리스트로 돌아가기', plain: true }}
      actions={
        stores.length > 1 ? (
          <label className="flex min-h-10 items-center text-body text-muted-foreground">
            <select aria-label="지점" className="cursor-pointer appearance-none bg-transparent pr-1 text-right outline-none [field-sizing:content]" value={store} onChange={(e) => setStore(e.target.value as StoreId)}>
              {STORES.filter((s) => stores.includes(s.id)).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.short}
                </option>
              ))}
            </select>
            <Chevron />
          </label>
        ) : undefined
      }
    >
      <ChecklistItemManager store={store} onStore={setStore} onManageStores={setStores} />
    </PageShell>
  );
}

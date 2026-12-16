'use client';

import HoursEditor from '@/components/garden/checklist/HoursEditor';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { useInitialStore } from '@/lib/garden/home-store-client';
import { STORES } from '@/lib/types';
import SettingsSection from './SettingsSection';
import type { useStoreHours } from './useStoreHours';

// 운영시간(2026-12-15 대표 지시로 체크리스트 설정에서 옮김) — 지점은 밑줄 탭(D4), 요일 묶음 줄을 누르면 아래에서 고친다.
// 고치는 권한은 그 지점 체크리스트 관리 담당 · 운영진(API 가 canEdit 으로 알려 준다). 그 밖에는 보기만.

export default function StoreHoursSection({ state }: { state: ReturnType<typeof useStoreHours> }) {
  const { data, error, save } = state;
  const stores = STORES.filter((s) => data?.[s.id]);
  const { store, setStore } = useInitialStore('pangyo');
  const cur = data?.[store] ?? (stores[0] ? data?.[stores[0].id] : undefined);
  const curStore = data?.[store] ? store : stores[0]?.id;
  if (!data || !cur || !curStore) return null;

  return (
    <SettingsSection
      id="hours"
      title="운영시간"
      desc="정기 휴무와 체크리스트 기한의 바탕입니다. 기한을 따로 정하지 않은 요일은 마감 종료 30분 뒤, 여는 조는 오픈 근무자 퇴근 시각까지입니다."
    >
      {stores.length > 1 && (
        <div className="mb-4">
          <UnderlineTabs items={stores.map((s) => ({ id: s.id, label: s.label }))} value={curStore} onSelect={setStore} ariaLabel="지점" />
        </div>
      )}
      <HoursEditor key={curStore} hours={cur.hours} deadlines={cur.deadlines} canEdit={cur.canEdit} onSave={(days, h) => save(curStore, days, h)} />
      {error && <p className="ta-error mt-4 text-body">{error}</p>}
    </SettingsSection>
  );
}

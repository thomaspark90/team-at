'use client';

import { useMemo, useState, type ReactNode } from 'react';
import GardenOps from '@/components/garden/GardenOps';
import GrinderUpkeep from '@/components/garden/GrinderUpkeep';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import { GoRow, TaskRow } from './HomeRows';
import TeamList from './TeamList';
import { useGardenBoard } from './useGardenBoard';

type Tab = 'mine' | 'team' | 'tools';

// 가든 홈 본문(2026-12-29 대표 결정 — 시안 2안 「탭」): 한 번에 한 가지만 본다.
//  · 내 차례 — 들어오면 먼저 보이는 내 일
//  · 팀 전체 — 할 일 · 진행 중 · 완료 목록
//  · 도구 — 원두 사용량 · 네임택 프린트 · 그라인더 관리 · 캘리브레이션
// 날씨와 원두 수령은 홈에서 모두 뺐다(같은 날) — 수령 대기 발주는 홈 목록에 올리지 않고, 수령은 필터커피 화면 하단 [원두 수령](BeanReceiveFab)에서만 한다.
// tabsEnd — 탭 줄 오른쪽 끝에 놓을 것(가든 홈은 가든서비스 로고).
export default function GardenHome({ tabsEnd }: { tabsEnd?: ReactNode }) {
  const { data } = useGardenBoard();
  const [tab, setTab] = useState<Tab>('mine');
  // 수령 대기 카드는 홈에서 숨긴다 — 탭의 건수도 이 목록 기준
  const cards = useMemo(() => (data?.cards ?? []).filter((c) => !c.receive), [data]);
  const mine = useMemo(() => cards.filter((c) => c.mine && c.column !== 'done'), [cards]);

  if (!data) return <p className="text-body text-muted-foreground">할 일을 불러오는 중…</p>;

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-4">
        <UnderlineTabs<Tab>
          ariaLabel="홈 보기"
          value={tab}
          onSelect={setTab}
          items={[
            { id: 'mine', label: `내 차례 ${mine.length}` },
            { id: 'team', label: `팀 전체 ${cards.length}` },
            { id: 'tools', label: '도구' },
          ]}
        />
        {tabsEnd}
      </div>
      <div className="mt-4">
        {tab === 'mine' &&
          (mine.length === 0 ? (
            <p className="m-0 py-3 text-body text-muted-foreground">지금 내 차례인 일은 없어요.</p>
          ) : (
            mine.map((c) => <TaskRow key={c.id} card={c} />)
          ))}
        {tab === 'team' && (
          <div className="pt-3">
            <TeamList cards={cards} />
          </div>
        )}
        {tab === 'tools' && (
          <div>
            {/* 원두 사용량은 내비에 없는 화면 — 스탭 계정도 이 줄로 들어간다 */}
            <GoRow href="/garden/bean-usage" label="원두 사용량" />
            {data.canNametag && <GoRow href="/garden/nametags" label="네임택 프린트" />}
            <div className="mt-8 space-y-8">
              <GrinderUpkeep rows={data.grinder} />
              <GardenOps />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

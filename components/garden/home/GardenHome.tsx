'use client';

import { useMemo, useState, type ReactNode } from 'react';
import GardenOps from '@/components/garden/GardenOps';
import GrinderUpkeep from '@/components/garden/GrinderUpkeep';
import UnderlineTabs from '@/components/garden/checklist/UnderlineTabs';
import DailyReviewTask, { useDailyReviewCount } from '@/components/garden/schedule/DailyReviewTask';
import MonthConfirmTasks, { useMonthConfirm } from '@/components/garden/schedule/MonthConfirmTasks';
import SheetRefreshTask from '@/components/garden/schedule/SheetRefreshTask';
import { GoRow, TaskRow } from './HomeRows';
import TeamList from './TeamList';
import { useGardenBoard } from './useGardenBoard';

type Tab = 'mine' | 'team' | 'tools';

// 가든 홈 본문(2026-12-29 대표 결정 — 시안 2안 「탭」): 한 번에 한 가지만 본다.
//  · 업무(옛 「내 차례」, 같은 날 이름 변경) — 들어오면 먼저 보이는 내 일. 달 단위 스케줄 확정 줄(MonthConfirmTasks) · 그날 근무 정리 줄(DailyReviewTask)이 맨 위.
//    확정 담당 중 focusHome 인 계정은 「업무」에 스케줄 확정만 두고, 자기 차례 카드는 「팀 전체」에서만 본다.
//  · 팀 전체 — 할 일 · 진행 중 · 완료 목록
//  · 도구 — 원두 사용량 · 네임택 프린트 · 그라인더 관리 · 캘리브레이션
// 날씨와 원두 수령은 홈에서 모두 뺐다(같은 날) — 수령 대기 발주는 홈 목록에 올리지 않고, 수령은 필터커피 화면 하단 [원두 수령](BeanReceiveFab)에서만 한다.
// tabsEnd — 탭 줄 오른쪽 끝에 놓을 것(가든 홈은 가든서비스 로고).
export default function GardenHome({ tabsEnd }: { tabsEnd?: ReactNode }) {
  const { data } = useGardenBoard();
  const { data: monthConfirm, reload: reloadMonthConfirm } = useMonthConfirm(true);
  const dailyReview = useDailyReviewCount(); // 근무 정리 줄이 뜨면 업무 숫자에 넣는다
  const [tab, setTab] = useState<Tab>('mine');
  // 수령 대기 카드는 홈에서 숨긴다 — 탭의 건수도 이 목록 기준
  const cards = useMemo(() => (data?.cards ?? []).filter((c) => !c.receive), [data]);
  const mine = useMemo(
    () => (monthConfirm?.focusHome ? [] : cards.filter((c) => c.mine && c.column !== 'done')),
    [cards, monthConfirm],
  );

  if (!data || monthConfirm === null) return <p className="text-body text-muted-foreground">할 일을 불러오는 중…</p>;

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-4">
        <UnderlineTabs<Tab>
          ariaLabel="홈 보기"
          value={tab}
          onSelect={setTab}
          items={[
            { id: 'mine', label: `업무 ${mine.length + monthConfirm.items.length + dailyReview}` },
            { id: 'team', label: `팀 전체 ${cards.length}` },
            { id: 'tools', label: '도구' },
          ]}
        />
        {tabsEnd}
      </div>
      <div className="mt-4">
        {tab === 'mine' && (
          <>
            <MonthConfirmTasks data={monthConfirm} onChanged={reloadMonthConfirm} />
            {/* 근무표 시트를 지금 반영하는 버튼 — 확정 담당 · 운영진 · 대표에게만 보인다. 할 일이 아니라 업무 숫자에는 넣지 않는다 */}
            <SheetRefreshTask onChanged={reloadMonthConfirm} />
            <DailyReviewTask />
            {mine.length === 0 ? (
              monthConfirm.items.length + dailyReview > 0 ? null : (
                <p className="m-0 py-3 text-body text-muted-foreground">지금 내 차례인 일은 없어요.</p>
              )
            ) : (
              mine.map((c) => <TaskRow key={c.id} card={c} />)
            )}
          </>
        )}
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

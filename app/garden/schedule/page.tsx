'use client';

import { useState } from 'react';
import StoreDropdown from '@/components/garden/checklist/StoreDropdown';
import PeopleShell from '@/components/garden/people/PeopleShell';
import { usePending } from '@/components/garden/people/usePending';
import DayView from '@/components/garden/schedule/DayView';
import ImageExport, { MyScheduleFab } from '@/components/garden/schedule/ImageExport';
import MonthCalendar from '@/components/garden/schedule/MonthCalendar';
import MyMonthCheck from '@/components/garden/schedule/MyMonthCheck';
import MyOvertime from '@/components/garden/schedule/MyOvertime';
import ScheduleBoard from '@/components/garden/schedule/ScheduleBoard';
import SoloToggle, { soloStyle } from '@/components/garden/schedule/SoloToggle';
import SegmentControl from '@/components/nav/SegmentControl';
import { useInitialStore } from '@/lib/garden/home-store-client';
import { weekStartOf } from '@/lib/schedule/time';
import { addDays, kstToday } from '@/lib/teaching/kst';

// 스케줄 › 근무표 — 운영진이 주간 계획을 작성·배포하고 실제 근무를 고친다. 직원은 배포된 계획을 본다.
// 「일 / 주 / 월」 — 일 · 월은 보기 전용(월 2026-12-16, 일 2026-12-29). 세 보기가 같은 날짜 하나를 나눠 써서 오가도 보던 자리가 이어진다.
type Span = 'day' | 'week' | 'month';
const SPANS = [{ id: 'day', label: '일' }, { id: 'week', label: '주' }, { id: 'month', label: '월' }];
// 「추가근무」 버튼은 잠시 숨긴다(2026-12-31 대표 지시) — 기능을 서로 확인한 뒤 다시 연다. 켜려면 true 로.
const SHOW_OVERTIME: boolean = false;

export default function GardenSchedulePage() {
  const { store, setStore, ready } = useInitialStore('yangjae');
  const [span, setSpan] = useState<Span>('week');
  const [date, setDate] = useState(kstToday);
  // 「내 스케줄」(2026-12-29 대표 지시) — 명부에 이어진 계정이면 켤 수 있다. 켜면 이 화면에서 내 줄만 남고 나머지 사람 줄은 색 없이 12% 로 흐려진다(2026-12-31 대표 선택 · 흐림 시안 3안 — 50% 에서 낮춤). 두 지점에 나가는 사람은 다른 지점 근무가 점선 막대로 함께 보인다(2026-12-31 · 시안 2안).
  // 사람 줄마다 붙은 data-staff 로 가린다(WeekGrid · CrewBars · MonthCalendar). 이 화면에 내 줄이 하나도 없으면 흐리지 않는다(:has).
  const me = usePending()?.me ?? null;
  const [mine, setMine] = useState(false);
  const focus = mine && me != null ? me : null;
  // 「가리기」(2026-12-31 대표 지시) — 「내 스케줄」을 켠 동안 다른 사람 줄을 흐리는 대신 아예 가린다. 「전체 보기」로 끄면 함께 풀린다.
  const [solo, setSolo] = useState(false);
  // 이번 주로 돌아오면 오늘을, 다른 주로 가면 그 주 월요일을 고른 날로 둔다
  const openWeek = (w: string) => {
    const today = kstToday();
    setDate(today >= w && today <= addDays(w, 6) ? today : w);
  };
  // 「일 · 주 · 월」은 날 · 주 · 달 고르기와 같은 줄 오른쪽 끝에 둔다(2026-12-29 대표 선택 · 화면 다시 짜기 2안) — 세 보기가 같은 자리에 그린다
  // 그 옆 「공유하기」(운영진만) — 근무표를 단톡방에 올릴 그림으로. 월 보기에서 열면 그 달, 일 · 주 보기에서 열면 그 주가 먼저 골라진다
  const spans = (
    <div className="flex w-full items-center gap-3 sm:w-auto">
      <SegmentControl ariaLabel="보기" items={SPANS} value={span} onSelect={(id) => setSpan(id as Span)} />
      <span className="ml-auto"><ImageExport store={store} date={date} initial={span === 'month' ? 'month' : 'week'} focus={focus} /></span>
    </div>
  );
  return (
    <PeopleShell actions={<StoreDropdown value={store} onChange={setStore} />}>
      {/* 월말 본인 확인(2026-12-29) — 운영진이 확인 요청을 보낸 근무자 본인에게만 보인다 */}
      <MyMonthCheck />
      {!ready ? null : span === 'day' ? (
        <DayView store={store} date={date} onDate={setDate} aside={spans} focus={focus} />
      ) : span === 'week' ? (
        <ScheduleBoard store={store} weekStart={weekStartOf(date)} onWeek={openWeek} aside={spans} focus={focus} />
      ) : (
        <MonthCalendar store={store} date={date} onDate={setDate} onOpenWeek={(w) => { openWeek(w); setSpan('week'); }} aside={spans} focus={focus} />
      )}
      {focus != null && (
        <style>{`body:has([data-staff="${focus}"]) [data-staff]:not([data-staff="${focus}"]) { opacity: 0.12; filter: grayscale(1); } [data-staff="${focus}"] { font-weight: 500; }`}</style>
      )}
      {focus != null && solo && <style>{soloStyle(focus)}</style>}
      {/* 오른쪽 아래 떠 있는 묶음(2026-12-30 대표 선택 · 하단 버튼 시안 A) — 흰 바 하나에 「추가근무」(누르면 아래 시트에서 남기고 이번 달 기록을 본다) | 「내 스케줄」(켜면 그 칸만 검정). 둘 다 명부에 계정이 이어진 본인에게만 */}
      {ready && me != null && (
        <div className="ta-fab-side ta-fab-group print:hidden">
          {SHOW_OVERTIME && (
            <>
              <MyOvertime />
              <span aria-hidden className="h-[18px] w-px bg-border" />
            </>
          )}
          <MyScheduleFab on={mine} onToggle={() => { setMine(!mine); setSolo(false); }} />
          {focus != null && (
            <>
              <span aria-hidden className="h-[18px] w-px bg-border" />
              <SoloToggle on={solo} onToggle={() => setSolo(!solo)} />
            </>
          )}
        </div>
      )}
    </PeopleShell>
  );
}

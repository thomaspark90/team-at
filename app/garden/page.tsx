'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import GardenOps from '@/components/garden/GardenOps';
import WeatherStrip from '@/components/garden/WeatherStrip';
import WorkBoard from '@/components/garden/WorkBoard';

// 가든 홈(옛 이름 "작업 보드") — 2026-09-09 소프트 UI 4단계: 행동이 위, 참고는 한 줄.
//  · 제목 아래 날씨는 오늘·내일 한 줄(WeatherStrip compact) — 2주 예보는 눌러야 펼쳐진다.
//  · 원두 사용량 숫자는 홈에서 뺐다(2026-12-29 대표 결정 — 머리줄이 지저분해서). 날씨 아랫줄의 「원두 사용량 ›」 링크만 남고,
//    숫자는 원두 사용량 화면(/garden/bean-usage)과 상품 추이의 구획(BeanUsagePanel)에서 본다.
//  · 2026-11-24 디자인 개선: 넓은 화면은 두 단 — 왼쪽 내 차례·팀 전체(접힌 한 줄), 오른쪽 참고 칸(그라인더 관리·캘리브레이션).
//    패널 상자 없이 흰 바탕·옅은 음영으로만 나눈다. '레시피 미설정 원두' 카드는 「내 차례」·필터커피 「설정 필요」와 겹쳐 홈에서 뺐다.
export default function GardenPage() {
  // 날씨 줄은 휴대폰·태블릿에서도 항상 보인다(2026-12-08 대표 지시 — 11-20의 i 버튼 접기 폐지).
  return (
    <PageShell nav={<GardenNav />}>
      {/* 머리줄(2026-11-20 대표 지시): 왼쪽엔 가든서비스 로고만, 날씨는 오른쪽 정렬.
          좁은 화면에서는 오른쪽 묶음이 로고 아래로 내려가 폭 전체를 쓰고(basis 320px), 정렬은 그대로 오른쪽.
          로고는 초록 한 색 SVG(public/brand) — 일러스트 원본 GS Logo 에서 내보냄. 화면 이름은 "가든 홈"(내비 표기 "홈"). */}
      <header className="mb-10 flex flex-wrap items-start justify-between gap-x-10 gap-y-5">
        <h1 className="m-0 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/garden-service-logo.svg" alt="가든 서비스 홈" className="block h-12 w-auto" />
        </h1>
        <div id="garden-home-info" className="min-w-0 flex-1 basis-full sm:basis-[320px]">
          <WeatherStrip compact alignEnd />
        </div>
      </header>
      <WorkBoard aside={<GardenOps />} />
    </PageShell>
  );
}

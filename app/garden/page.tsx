'use client';

import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import GardenHome from '@/components/garden/home/GardenHome';

// 가든 홈(옛 이름 "작업 보드") — 2026-12-29 대표 결정으로 탭 세 개(내 차례 · 팀 전체 · 도구)로 나눴다. 본문은 GardenHome.
//  · 같은 날 날씨를 홈에서 모두 뺐다(오늘·내일 한 줄, 2주 예보, 「판매 분석 ›」). 날씨 × 판매 분석 화면(/garden/weather)은 내비 「분석 ▾」 에 그대로 있다.
//  · 하단 [원두 수령] 버튼은 필터커피 화면으로 옮겼다. 원두 사용량 · 네임택 프린트 링크와 그라인더 관리는 「도구」 탭 안으로.
//  · 로고는 탭 줄 오른쪽 끝에 작게(같은 날 대표 결정, 시안 B) — 전역 바의 team at 로고 아래에 로고가 한 줄을 더 차지하지 않게.
//    초록 한 색 SVG(public/brand) — 일러스트 원본 GS Logo 에서 내보냄. 화면 이름은 "가든 홈"(내비 표기 "홈").
//  · 한 줄 목록 화면이라 본문 폭은 medium(760px) — PC 에서 줄이 1400 까지 늘어지지 않게.
export default function GardenPage() {
  return (
    <PageShell nav={<GardenNav />} width="medium">
      <GardenHome
        tabsEnd={
          <h1 className="m-0 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/garden-service-logo.svg" alt="가든 서비스 홈" className="block w-auto" style={{ height: 22 }} />
          </h1>
        }
      />
    </PageShell>
  );
}

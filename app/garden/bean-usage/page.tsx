import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import BeanUsageDaily from '@/components/garden/bean-usage/BeanUsageDaily';

// 원두 사용량(2026-12-08 대표 grill 결정) — 홈 날씨 아랫줄의 「원두 사용량 ›」 링크와 상품 추이의 「일별 보기 ›」에서 들어온다(2026-12-29). 메뉴 항목은 없다.
// 탭 레지스트리에 없는 경로라 가든 섹션 계정이면 열리고, 데이터는 API 가 홈 탭(dashboard) 권한으로 거른다.
// 예보 기반 예측은 다음 단계.
export default function GardenBeanUsagePage() {
  return (
    <PageShell nav={<GardenNav />} width="wide">
      <BeanUsageDaily />
    </PageShell>
  );
}

export const metadata = { title: '원두 사용량' };

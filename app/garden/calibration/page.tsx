'use client';

import dynamic from 'next/dynamic';
import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import GrindMeasurementUpload from '@/components/garden/GrindMeasurementUpload';
import GrinderAlignmentLog from '@/components/garden/GrinderAlignmentLog';

// recharts 포함 차트 번들은 별도 청크로 지연 로드 — 업로드 창이 먼저 그려진다
const GrindCalibrationCharts = dynamic(() => import('@/components/garden/GrindCalibrationCharts'), {
  ssr: false,
  loading: () => <p className="text-body text-muted-foreground">차트 불러오는 중…</p>,
});

export default function GardenCalibrationPage() {
  return (
    <PageShell nav={<GardenNav />} width="wide">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 56 }}>
        {/* 페이지 제목은 내비 활성 탭이 이미 알려줘서 생략(2026-08-09) */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <a href="/garden/calibration/report" className="text-body underline text-muted-foreground hover:text-foreground">
            2026-07-16 기준선 리포트 보기 ›
          </a>
        </div>

        {/* 지점별 얼라인먼트 날짜 기록 */}
        <GrinderAlignmentLog />

        {/* 측정 업로드 */}
        <div className="ta-panel">
          <GrindMeasurementUpload />
        </div>

        {/* 이전 자료 + 신규 측정 시각화 */}
        <div className="ta-panel">
          <GrindCalibrationCharts />
        </div>
      </div>
    </PageShell>
  );
}

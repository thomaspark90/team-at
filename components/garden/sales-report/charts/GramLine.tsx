'use client';

import PointLines from './PointLines';
import { SLOTS } from './chart-kit';

// 브런치바 접시당 평균 g — 세일즈 › 브런치에서만(2026-12-07 대표 결정, 시안 4-A).
// 그램 = 정가 ÷ 그램당 단가(lib/finance/gramProducts.ts) [추정] — 저울 값이 아니라 금액에서 거꾸로 센 값.
export type GramPointView = { label: string; grams: number; plates: number };

export default function GramLine({ points, partial, priceLabel }: { points: GramPointView[]; partial?: boolean[]; priceLabel: string }) {
  if (points.length === 0) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const floor = Math.max(0, Math.floor((Math.min(...points.map((p) => p.grams)) * 0.9) / 50) * 50);
  const plates = points.reduce((s, p) => s + p.plates, 0);
  const diff = Math.round(last.grams) - Math.round(first.grams);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="m-0 text-body font-medium">브런치바 접시당 평균 g</h3>
        <span className="text-caption text-muted-foreground tabular">이 기간 {plates.toLocaleString('ko-KR')}접시</span>
      </div>
      <p className="m-0 text-caption text-muted-foreground">
        단위: g · 정가 ÷ 단가({priceLabel})로 거꾸로 센 값 [추정] · 세로는 {floor}g부터
      </p>
      <PointLines
        xLabels={points.map((p) => p.label)}
        series={[
          {
            key: 'g',
            label: 'g/접시',
            color: SLOTS[1],
            values: points.map((p) => Math.round(p.grams)),
            tips: points.map((p) => `${Math.round(p.grams)}g · ${p.plates.toLocaleString('ko-KR')}접시`),
          },
        ]}
        kind="count"
        partial={partial}
        endLabels
        floor={floor}
        height={220}
        ariaLabel="브런치바 접시당 평균 그램"
      />
      {points.length > 1 && (
        <p className="m-0 text-caption text-muted-foreground">
          {first.label} {Math.round(first.grams)}g → {last.label} {Math.round(last.grams)}g ({diff > 0 ? '+' : ''}
          {diff}g) · 접시 {first.plates.toLocaleString('ko-KR')} → {last.plates.toLocaleString('ko-KR')}개
        </p>
      )}
    </div>
  );
}

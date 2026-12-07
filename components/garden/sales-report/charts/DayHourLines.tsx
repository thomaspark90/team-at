'use client';

import PointLines from './PointLines';
import { SLOTS } from './chart-kit';
import type { DayHourLines as Data } from '@/lib/garden/sales-hours';

// 언제 팔리나 — 평일 vs 주말 시간대별 하루 평균 매출(2026-12-07 대표 결정, 시안 1-B).
// 인력 배치·오픈 준비량 판단용. 데이터는 시간대 행이 있는 양재천만.
const man = (v: number) => `${Math.round(v / 10_000).toLocaleString('ko-KR')}만 원`;
const won = (v: number) => `${Math.round(v).toLocaleString('ko-KR')}원`;

export default function DayHourLines({ data, note }: { data: Data; note?: string }) {
  const peak = (vals: number[]) => vals.reduce((b, v, i) => (v > vals[b] ? i : b), 0);
  const wk = peak(data.weekday);
  const we = peak(data.weekend);
  const series = [
    { key: 'weekend', label: '주말', color: SLOTS[0], values: data.weekend, tips: data.weekend.map(won) },
    { key: 'weekday', label: '평일', color: SLOTS[1], values: data.weekday, tips: data.weekday.map(won) },
  ].filter((s) => (s.key === 'weekend' ? data.weekendDays : data.weekdayDays) > 0);
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-caption text-muted-foreground">
        단위: 만 원 (하루 평균, VAT 별도) · 평일 {data.weekdayDays}일 · 주말 {data.weekendDays}일 평균(휴무일 제외){note ? ` · ${note}` : ''}
      </p>
      <PointLines
        xLabels={data.hours.map((h) => `${h}시`)}
        tipTitles={data.hours.map((h) => `${h}시~${h + 1}시 하루 평균`)}
        series={series}
        kind="won"
        endLabels
        height={260}
        ariaLabel="평일·주말 시간대별 하루 평균 매출"
      />
      {data.weekdayDays > 0 && data.weekendDays > 0 && (
        <p className="m-0 text-caption text-muted-foreground">
          가장 바쁜 시간 — 평일 {data.hours[wk]}시(하루 평균 {man(data.weekday[wk])}), 주말 {data.hours[we]}시({man(data.weekend[we])}).
        </p>
      )}
    </div>
  );
}

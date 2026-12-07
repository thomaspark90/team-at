'use client';

// 세일즈 탭 그래프 공용 — 지표 토글·축 표기·범례·툴팁. 색 슬롯은 chart-colors.ts.
export { SLOTS, OTHER, MAX_SERIES } from './chart-colors';
export const GRID = 'var(--chart-grid-stroke)';
export const AXIS = 'var(--chart-axis-text)';
export const SURFACE = 'var(--chart-surface)';
export const axisTick = { fontSize: 12, fill: AXIS };

export type Metric = 'qty' | 'supply';
export const METRIC_LABEL: Record<Metric, string> = { qty: '판매량', supply: '매출' };

const n0 = (n: number) => Math.round(n).toLocaleString('ko-KR');
/** 값 표기 — 판매량은 개, 매출은 원(공급가액·VAT 별도). */
export const fmt = (m: Metric, v: number) => (m === 'qty' ? `${n0(v)}개` : `${n0(v)}원`);
/** 축 눈금 — 매출은 만 원 단위로 줄여 쓴다(축 제목에 단위 표기). */
export const tickFmt = (m: Metric) => (v: number) => (m === 'qty' ? n0(v) : n0(v / 10_000));
export const axisUnit = (m: Metric) => (m === 'qty' ? '개' : '만 원 (VAT 별도)');

export function MetricToggle({ value, onChange }: { value: Metric; onChange: (m: Metric) => void }) {
  return (
    <div className="flex items-center gap-4 text-body" role="radiogroup" aria-label="지표">
      {(['qty', 'supply'] as Metric[]).map((m) => (
        <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)} className={`fc-txt ${value === m ? 'on' : ''}`}>
          {METRIC_LABEL[m]}
        </button>
      ))}
    </div>
  );
}

/** 범례 한 칸 — 색 점 + 글자(글자는 본문 색, 색은 점만). */
export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-caption text-muted-foreground">
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: color, display: 'inline-block' }} />
      {label}
    </span>
  );
}

/** 툴팁 상자 — 제목 + 줄(색 점 · 이름 · 값). */
export function TipBox({ title, lines }: { title: string; lines: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="rounded-md border border-border bg-background px-3 py-2 text-body shadow-sm">
      <div className="mb-1 text-caption text-muted-foreground">{title}</div>
      {lines.map((l) => (
        <div key={l.label} className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            {l.color && <span aria-hidden style={{ width: 8, height: 8, borderRadius: 2, background: l.color, display: 'inline-block' }} />}
            {l.label}
          </span>
          <span className="tabular">{l.value}</span>
        </div>
      ))}
    </div>
  );
}

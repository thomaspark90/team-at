'use client';

import { fmtDuration, MINUTE_CHOICES } from '@/lib/schedule/adjust';
import { fmtMin } from '@/lib/schedule/time';

// 근무 변동 입력 조각 — 근무자 화면(MyOvertime)과 운영진 화면(DailyReview)이 함께 쓴다.
export function Chips<T extends string | number>({ label, items, value, onChange, text }: { label: string; items: T[]; value: T | null; onChange: (v: T) => void; text?: (v: T) => string }) {
  return (
    <div>
      <p className="m-0 mb-1 text-caption text-muted-foreground">{label}</p>
      <div className="ta-seg" role="radiogroup" aria-label={label}>
        {items.map((it) => (
          <button key={String(it)} type="button" role="radio" aria-checked={value === it} className={`ta-seg-item ${value === it ? 'ta-seg-on' : ''}`} onClick={() => onChange(it)}>
            {text ? text(it) : String(it)}
          </button>
        ))}
      </div>
    </div>
  );
}

export const MinuteChips = ({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number) => void }) => <Chips label={label} items={MINUTE_CHOICES} value={value} onChange={onChange} text={fmtDuration} />;

const TIMES = Array.from({ length: (24 - 5) * 2 + 1 }, (_, i) => 300 + i * 30); // 5시 ~ 24시
/** 계획 없는 날의 근무 시각(30분 단위) */
export function TimeRange({ start, end, onChange }: { start: number | null; end: number | null; onChange: (start: number | null, end: number | null) => void }) {
  const pick = (v: string) => (v === '' ? null : Number(v));
  return (
    <div>
      <p className="m-0 mb-1 text-caption text-muted-foreground">근무한 시각 (30분 단위)</p>
      <div className="flex items-center gap-2 text-body">
        <select aria-label="시작" className="ta-input w-[96px]" value={start ?? ''} onChange={(e) => onChange(pick(e.target.value), end)}>
          <option value="">시작</option>
          {TIMES.slice(0, -1).map((m) => <option key={m} value={m}>{fmtMin(m)}</option>)}
        </select>
        <span>–</span>
        <select aria-label="끝" className="ta-input w-[96px]" value={end ?? ''} onChange={(e) => onChange(start, pick(e.target.value))}>
          <option value="">끝</option>
          {TIMES.slice(1).map((m) => <option key={m} value={m}>{fmtMin(m)}</option>)}
        </select>
      </div>
    </div>
  );
}

export async function sendAdjust(method: 'POST' | 'PATCH', body: Record<string, unknown>): Promise<string | null> {
  const r = await fetch('/api/garden-schedule/adjustments', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (r?.ok) return null;
  return (await r?.json().catch(() => null))?.error ?? '저장하지 못했습니다.';
}

'use client';

import type { ReactNode } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';
import { fmtDuration, MINUTE_CHOICES } from '@/lib/schedule/adjust';
import { fmtClock } from '@/lib/schedule/time';

// 근무 변동 입력 조각 — 근무자 화면(MyOvertime)과 운영진 화면(DailyReview)이 함께 쓴다.
// 줄 목록(2026-12-29 대표 선택 — 시트 C안 · 계획/실제 C안): 칸마다 한 줄, 라벨 왼쪽 · 값 오른쪽.
// 날짜 → 계획 → 추가 근무 시간 → 실제 순서로 놓아 더하기처럼 읽히게 한다.
const STEP_MIN = 30;
const MAX_MIN = MINUTE_CHOICES[MINUTE_CHOICES.length - 1]; // 4시간
const TIMES = Array.from({ length: (24 - 5) * 2 + 1 }, (_, i) => 300 + i * 30); // 5시 ~ 24시

/** 한 줄 — 라벨 왼쪽, 값 오른쪽. muted 면 고를 수 없는 값(계획) */
export function Row({ label, muted, children }: { label: string; muted?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-[56px] items-center gap-4 border-b border-border">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className={`ml-auto flex min-w-0 items-center justify-end text-right tabular ${muted ? 'text-muted-foreground' : ''}`}>{children}</span>
    </div>
  );
}

/** 눌러서 고르는 값 — 보이는 글자 위에 투명한 select 를 덮어 폰의 기본 고르기 창을 쓴다 */
export function Pick<T extends string | number>({ label, value, options, onChange, placeholder = '고르기' }: { label: string; value: T | null; options: { value: T; text: string }[]; onChange: (v: T) => void; placeholder?: string }) {
  const cur = options.find((o) => o.value === value);
  return (
    <span className="relative inline-flex min-h-[40px] items-center">
      <span className={cur ? '' : 'text-muted-foreground'}>{cur?.text ?? placeholder}</span>
      <Chevron className="ml-2" />
      <select aria-label={label} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={cur ? String(cur.value) : ''} onChange={(e) => { const o = options.find((x) => String(x.value) === e.target.value); if (o) onChange(o.value); }}>
        {!cur && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.text}</option>)}
      </select>
    </span>
  );
}

const STEP = 'flex h-10 w-10 items-center justify-center rounded-full text-body ring-1 ring-inset ring-foreground/20 disabled:opacity-40';
/** 시간 — − + 로 30분씩(0분 ~ 4시간) */
export function Stepper({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <>
      <span className={value ? '' : 'text-muted-foreground'}>{value ? fmtDuration(value) : '0분'}</span>
      <span className="ml-3 flex gap-1.5">
        <button type="button" aria-label="30분 줄이기" className={STEP} disabled={!value} onClick={() => onChange(value && value > STEP_MIN ? value - STEP_MIN : null)}>−</button>
        <button type="button" aria-label="30분 늘리기" className={STEP} disabled={(value ?? 0) >= MAX_MIN} onClick={() => onChange((value ?? 0) + STEP_MIN)}>+</button>
      </span>
    </>
  );
}

/** 계획 없는 날의 근무 시각(30분 단위) — 한 줄 */
export function TimeRow({ start, end, onChange }: { start: number | null; end: number | null; onChange: (start: number | null, end: number | null) => void }) {
  return (
    <Row label="근무한 시각">
      <Pick label="시작" placeholder="시작" value={start} options={TIMES.slice(0, -1).map((m) => ({ value: m, text: fmtClock(m) }))} onChange={(v) => onChange(v, end)} />
      <span className="mx-2 text-muted-foreground">–</span>
      <Pick label="끝" placeholder="끝" value={end} options={TIMES.slice(1).map((m) => ({ value: m, text: fmtClock(m) }))} onChange={(v) => onChange(start, v)} />
    </Row>
  );
}

/** 메모 — 한 줄 */
export function NoteRow({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex min-h-[56px] items-center gap-4 border-b border-border">
      <span className="shrink-0 text-muted-foreground">메모</span>
      <input aria-label="한 줄 메모" className="min-w-0 flex-1 bg-transparent text-right text-body outline-none placeholder:text-muted-foreground/70" placeholder="선택" maxLength={200} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export async function sendAdjust(method: 'POST' | 'PATCH', body: Record<string, unknown>): Promise<string | null> {
  const r = await fetch('/api/garden-schedule/adjustments', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  if (r?.ok) return null;
  return (await r?.json().catch(() => null))?.error ?? '저장하지 못했습니다.';
}

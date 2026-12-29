import { addDays } from '@/lib/teaching/kst';
import { STEP_MIN, fmtClock, segmentError } from './time';
import type { Segment } from './types';

// 근무 변동(순수, 2026-12-29 대표 지시) — 추가근무는 근무자가 앱에서 남기고 운영진이 승인한다. 줄어든 근무(일찍 퇴근 · 늦게 출근 · 쉬었음)는 받지 않는다(같은 날 대표 지시 — 거의 없어 뺌. 드문 경우엔 근무표에서 그날 실제를 직접 고친다). 예전 기록을 읽을 수 있게 종류 · 이름만 남긴다.
// 승인 · 운영진 기록은 그날 「실제」 근무로 반영된다. 금액은 다루지 않고 시간만 모은다. 30분 단위.

export type AdjustKind = 'overtime' | 'early' | 'late' | 'off';
export type AdjustStatus = 'pending' | 'approved' | 'rejected';
export const ADJUST_KINDS: AdjustKind[] = ['overtime']; // 새로 남길 수 있는 종류
export const ADJUST_LABEL: Record<AdjustKind, string> = { overtime: '추가근무', early: '일찍 퇴근', late: '늦게 출근', off: '쉬었음' };
export const ADJUST_STATUS_LABEL: Record<AdjustStatus, string> = { pending: '확인 대기', approved: '승인', rejected: '반려' };
export const OVERTIME_REASONS = ['교대 지연', '손님 많음', '대타', '행사 · 준비', '기타'];
/** 고르는 시간 — 30분부터 4시간까지 */
export const MINUTE_CHOICES = [30, 60, 90, 120, 150, 180, 210, 240];

export interface Adjustment {
  id: number;
  store: string;
  staffId: number;
  date: string;
  kind: AdjustKind;
  minutes: number;
  result: Segment | null;
  reason: string;
  note: string;
  status: AdjustStatus;
  source: 'staff' | 'editor';
  requestedAt: string;
  decisionNote: string;
}

/** 90 → '1시간 30분' */
export function fmtDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? `${h}시간` : '', m ? `${m}분` : ''].filter(Boolean).join(' ') || '0분';
}

const firstOfNextMonth = (ymd: string): string => {
  const [y, m] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
};

/**
 * 근무자가 직접 남길 수 있는 마지막 날 — 근무한 날부터 2일 뒤(12/28 근무 → 12/30 밤 12시).
 * 달이 바뀌면 다음 달 1일까지만(급여일이 5일이라 지난달은 1일 밤 12시에 닫는다).
 */
export function staffDeadline(workDate: string): string {
  const two = addDays(workDate, 2);
  const first = firstOfNextMonth(workDate);
  return two < first ? two : first;
}
export const canStaffRecord = (workDate: string, today: string): boolean => workDate <= today && today <= staffDeadline(workDate);
/** 오늘 기준 근무자가 남길 수 있는 날(최근 날부터) */
export const recordableDates = (today: string): string[] => [0, 1, 2].map((n) => addDays(today, -n)).filter((d) => canStaffRecord(d, today));

/** 며칠 뒤에 남겼나 — 0 이면 당일 */
export const daysLate = (workDate: string, recordedYmd: string): number => Math.max(0, Math.round((Date.parse(recordedYmd) - Date.parse(workDate)) / 86400000));
export const lateLabel = (n: number): string => (n <= 0 ? '' : n === 1 ? '하루 뒤 기록' : `${n}일 뒤 기록`);

export type AdjustResult = { segment: Segment; off: false } | { segment: null; off: true };

/**
 * 변동을 반영한 그날 실제 근무. base = 지금의 근무(실제 기록이 있으면 그것, 없으면 계획), 없으면 null.
 * 계획이 없는 날의 추가근무(대타)는 given 으로 시작 · 끝을 받는다. 오류는 문구로 돌려준다.
 */
export function adjustedShift(base: Segment | null, kind: AdjustKind, minutes: number, given?: Segment | null): AdjustResult | string {
  if (kind === 'off') return base ? { segment: null, off: true } : '그날 근무가 없습니다.';
  if (!base) {
    if (kind !== 'overtime') return '그날 근무가 없습니다.';
    if (!given) return '근무한 시각을 넣어주세요.';
    const bad = segmentError([given]);
    return bad ?? { segment: given, off: false };
  }
  if (!Number.isInteger(minutes) || minutes <= 0 || minutes % STEP_MIN) return '시간은 30분 단위로 골라주세요.';
  if (kind === 'overtime') {
    if (base.end + minutes > 1440) return '자정을 넘는 근무는 근무표에서 직접 고쳐주세요.';
    return { segment: { start: base.start, end: base.end + minutes }, off: false };
  }
  if (base.end - base.start <= minutes) return '근무 시간보다 길게 줄일 수 없습니다. 쉬었음으로 기록하세요.';
  return { segment: kind === 'early' ? { start: base.start, end: base.end - minutes } : { start: base.start + minutes, end: base.end }, off: false };
}

/** 계획 대비 늘거나 줄어든 분 — 추가는 +, 줄어든 근무는 −. 쉬었음은 계획 길이만큼 − */
export function adjustDelta(kind: AdjustKind, minutes: number, base: Segment | null): number {
  if (kind === 'overtime') return minutes;
  if (kind === 'off') return base ? -(base.end - base.start) : 0;
  return -minutes;
}

/** '계획 7–16 → 실제 7–17:30' */
export function changeText(base: Segment | null, r: { segment: Segment | null; off: boolean }): string {
  const from = base ? `${fmtClock(base.start)}–${fmtClock(base.end)}` : '계획 없음';
  const to = r.off || !r.segment ? '쉬었음' : `실제 ${fmtClock(r.segment.start)}–${fmtClock(r.segment.end)}`;
  return `${base ? '계획 ' : ''}${from} → ${to}`;
}

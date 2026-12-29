import { fmtClockSegment } from './time';
import type { Segment, Shift } from './types';

// 월말 본인 확인(순수, 2026-12-29 대표 지시) — 운영진이 직접 보내고, 근무자가 「맞아요 / 다른 점이 있어요」로 답한다.
//  · 변동 = 그날 「실제」 기록이 계획과 다른 날. 신청 기록이 아니라 근무 자체를 비교해, 운영진이 근무표에서 고친 날도 빠지지 않고
//    급여에 쓰는 집계(계획 + 추가 − 줄어든 = 실제)와 늘 맞는다. 금액은 다루지 않는다.
//  · 답한 뒤 내역이 바뀌면(digest 가 달라지면) 그 답은 풀리고 다시 확인을 받는다.

export interface DayChange {
  staffId: number;
  date: string;
  store: string;
  delta: number; // 분. 추가 +, 줄어든 −
  from: string; // '7–16' · '계획 없음'
  to: string; // '7–17:30' · '쉬었음'
}
export interface ChangeSum {
  added: number; // 분
  reduced: number; // 분
  count: number; // 변동이 있는 날 수
}
export type CheckAnswer = 'ok' | 'differs';
export interface CheckRow {
  staffId: number;
  month: string;
  requestedAt: string;
  answer: CheckAnswer | null;
  digest: string;
  note: string;
}
/** none 아직 안 보냄 · waiting 답 기다림 · ok 맞아요 · differs 다른 점이 있어요 · changed 답한 뒤 내역이 바뀜 */
export type CheckStatus = 'none' | 'waiting' | 'ok' | 'differs' | 'changed';
export const CHECK_LABEL: Record<CheckStatus, string> = { none: '안 보냄', waiting: '아직', ok: '맞아요', differs: '다른 점 있음', changed: '내역 바뀜' };

const minutesOf = (list: Segment[]) => list.reduce((n, s) => n + s.end - s.start, 0);
const textOf = (list: Segment[], empty: string) => (list.length ? list.map(fmtClockSegment).join(', ') : empty);

/** 사람 · 날짜 · 지점마다 계획과 달라진 날 — 날짜순. 실제 기록이 없는 날은 계획대로 일한 것이라 나오지 않는다 */
export function dayChanges(shifts: Pick<Shift, 'staffId' | 'date' | 'store' | 'kind' | 'start' | 'end' | 'isOff'>[]): DayChange[] {
  const days = new Map<string, { staffId: number; date: string; store: string; plan: Segment[]; actual: Segment[]; recorded: boolean }>();
  for (const s of shifts) {
    const key = `${s.staffId}|${s.date}|${s.store}`;
    const d = days.get(key) ?? { staffId: s.staffId, date: s.date, store: s.store, plan: [], actual: [], recorded: false };
    if (s.kind === 'actual') d.recorded = true;
    if (!s.isOff && s.start != null && s.end != null) d[s.kind === 'actual' ? 'actual' : 'plan'].push({ start: s.start, end: s.end });
    days.set(key, d);
  }
  const out: DayChange[] = [];
  for (const d of Array.from(days.values())) {
    if (!d.recorded) continue;
    d.plan.sort((a, b) => a.start - b.start);
    d.actual.sort((a, b) => a.start - b.start);
    const from = textOf(d.plan, '계획 없음');
    const to = textOf(d.actual, '쉬었음');
    if (textOf(d.plan, '') === textOf(d.actual, '')) continue;
    out.push({ staffId: d.staffId, date: d.date, store: d.store, delta: minutesOf(d.actual) - minutesOf(d.plan), from, to });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.store.localeCompare(b.store) || a.staffId - b.staffId);
}

export const sumChanges = (list: DayChange[]): ChangeSum => ({
  added: list.reduce((n, c) => n + Math.max(0, c.delta), 0),
  reduced: list.reduce((n, c) => n + Math.max(0, -c.delta), 0),
  count: list.length,
});

/** 한 사람의 그 달 내역을 한 줄로 — 답할 때 저장해 두고 나중에 비교한다. 변동이 없으면 '-' */
export const digestOf = (list: DayChange[]): string => list.map((c) => `${c.date}|${c.store}|${c.from}>${c.to}`).join(';') || '-';

export function checkStatus(row: Pick<CheckRow, 'answer' | 'digest'> | null | undefined, digest: string): CheckStatus {
  if (!row) return 'none';
  if (!row.answer) return 'waiting';
  return row.digest === digest ? row.answer : 'changed';
}

/**
 * 「확인 요청 보내기」를 받을 사람 — 아직 안 보낸 사람이 있으면 그 사람들, 모두 보냈으면 답이 없거나 내역이 바뀐 사람.
 * 다른 점이 있다고 답한 사람은 운영진이 내역을 본 뒤 한 명씩 다시 보낸다. 계정이 없는 사람은 앱으로 받을 수 없어 뺀다.
 */
export function requestTargets(people: { staffId: number; hasAccount: boolean; status: CheckStatus }[]): { first: boolean; ids: number[] } {
  const can = people.filter((p) => p.hasAccount);
  const none = can.filter((p) => p.status === 'none');
  if (none.length) return { first: true, ids: none.map((p) => p.staffId) };
  return { first: false, ids: can.filter((p) => p.status === 'waiting' || p.status === 'changed').map((p) => p.staffId) };
}

export const requestTitle = (month: string, count: number): string => `${Number(month.slice(5))}월 근무 변동 ${count}건, 맞나요?`;

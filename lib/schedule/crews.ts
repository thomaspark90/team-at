import type { Shift } from './types';

// 스케줄 화면의 오픈 · 미들 · 마감(2026-12-29 대표 지시). 체크리스트 담당과 같은 규칙(lib/checklist/logic assignmentsFor):
// 가장 일찍 시작하는 사람들 = 오픈, 가장 늦게 끝나는 사람들 = 마감, 나머지 = 미들. 한 명이면 오픈이자 마감.
// 화면에 보이는 근무(계획 · 실제 보기 그대로)로 계산한다 — 체크리스트는 배포된 실제 근무 기준이라 작성 중인 주는 다를 수 있다.

export type CrewKey = 'open' | 'middle' | 'close';
export const CREW_KEYS: CrewKey[] = ['open', 'middle', 'close'];
export const CREW_LABEL: Record<CrewKey, string> = { open: '오픈', middle: '미들', close: '마감' };

export interface PersonSpan {
  id: number;
  start: number; // 그날 첫 출근(분)
  end: number; // 그날 마지막 퇴근(분)
  segments: { start: number; end: number }[];
}
export type DayCrews = Record<CrewKey, PersonSpan[]>;

const spansOf = (dayShifts: Shift[]): Map<number, PersonSpan> => {
  const by = new Map<number, PersonSpan>();
  for (const s of dayShifts) {
    if (s.isOff || s.start == null || s.end == null) continue;
    const p = by.get(s.staffId) ?? { id: s.staffId, start: s.start, end: s.end, segments: [] };
    p.start = Math.min(p.start, s.start);
    p.end = Math.max(p.end, s.end);
    p.segments.push({ start: s.start, end: s.end });
    by.set(s.staffId, p);
  }
  return by;
};

/**
 * 하루 근무를 조로 나눈다. 조 안은 출근 → 퇴근 → 이름 순. 오픈이면서 마감인 사람은 두 조에 다 든다.
 * planShifts 를 주면(실제 보기) 조는 계획 시각으로 정한다 — 30분 일찍 나오거나 늦게 갔다고 다른 사람의 조가 바뀌지 않게. 계획이 없던 사람은 실제 시각으로.
 */
export function crewsOfDay(dayShifts: Shift[], nameOf: (id: number) => string, planShifts?: Shift[]): DayCrews {
  const by = spansOf(dayShifts);
  const plan = planShifts ? spansOf(planShifts) : null;
  const at = (p: PersonSpan) => plan?.get(p.id) ?? p;
  const people = Array.from(by.values()).sort((a, b) => at(a).start - at(b).start || at(a).end - at(b).end || nameOf(a.id).localeCompare(nameOf(b.id), 'ko'));
  if (!people.length) return { open: [], middle: [], close: [] };
  const first = Math.min(...people.map((p) => at(p).start));
  const last = Math.max(...people.map((p) => at(p).end));
  const open = people.filter((p) => at(p).start === first);
  const close = people.filter((p) => at(p).end === last);
  return { open, close, middle: people.filter((p) => !open.includes(p) && !close.includes(p)) };
}

export interface Seg {
  start: number;
  end: number;
}
/** 계획보다 더 근무한 구간(2026-12-29) — 실제 근무에서 계획과 겹치는 부분을 뺀 나머지. 일찍 나왔으면 앞, 늦게 갔으면 뒤, 계획이 없던 날이면 전부. */
export function extraSegments(actual: Seg[], plan: Seg[]): Seg[] {
  const cuts = [...plan].sort((a, b) => a.start - b.start);
  const out: Seg[] = [];
  for (const a of actual) {
    let at = a.start;
    for (const p of cuts) {
      if (p.end <= at || p.start >= a.end) continue;
      if (p.start > at) out.push({ start: at, end: p.start });
      at = Math.max(at, p.end);
    }
    if (at < a.end) out.push({ start: at, end: a.end });
  }
  return out;
}

/** 줄로 그릴 묶음 — 오픈이면서 마감인 사람은 오픈 줄에 한 번만. 빈 조는 뺀다. */
export function crewRows(crews: DayCrews): { key: CrewKey; count: number; people: PersonSpan[] }[] {
  const seen = new Set<number>();
  return CREW_KEYS.map((key) => ({ key, count: crews[key].length, people: crews[key].filter((p) => !seen.has(p.id) && (seen.add(p.id), true)) })).filter((g) => g.people.length > 0);
}

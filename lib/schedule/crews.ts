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

/** 하루 근무를 조로 나눈다. 조 안은 출근 → 퇴근 → 이름 순. 오픈이면서 마감인 사람은 두 조에 다 든다. */
export function crewsOfDay(dayShifts: Shift[], nameOf: (id: number) => string): DayCrews {
  const by = new Map<number, PersonSpan>();
  for (const s of dayShifts) {
    if (s.isOff || s.start == null || s.end == null) continue;
    const p = by.get(s.staffId) ?? { id: s.staffId, start: s.start, end: s.end, segments: [] };
    p.start = Math.min(p.start, s.start);
    p.end = Math.max(p.end, s.end);
    p.segments.push({ start: s.start, end: s.end });
    by.set(s.staffId, p);
  }
  const people = Array.from(by.values()).sort((a, b) => a.start - b.start || a.end - b.end || nameOf(a.id).localeCompare(nameOf(b.id), 'ko'));
  if (!people.length) return { open: [], middle: [], close: [] };
  const first = Math.min(...people.map((p) => p.start));
  const last = Math.max(...people.map((p) => p.end));
  const open = people.filter((p) => p.start === first);
  const close = people.filter((p) => p.end === last);
  return { open, close, middle: people.filter((p) => !open.includes(p) && !close.includes(p)) };
}

/** 줄로 그릴 묶음 — 오픈이면서 마감인 사람은 오픈 줄에 한 번만. 빈 조는 뺀다. */
export function crewRows(crews: DayCrews): { key: CrewKey; count: number; people: PersonSpan[] }[] {
  const seen = new Set<number>();
  return CREW_KEYS.map((key) => ({ key, count: crews[key].length, people: crews[key].filter((p) => !seen.has(p.id) && (seen.add(p.id), true)) })).filter((g) => g.people.length > 0);
}

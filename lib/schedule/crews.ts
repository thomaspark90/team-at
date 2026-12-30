import { dayKind } from './hours';
import type { StoreId } from '@/lib/types';
import type { Shift } from './types';

// 스케줄 화면의 오픈 · 미들 · 마감(2026-12-29 대표 지시). 체크리스트 담당과 같은 규칙(lib/checklist/logic assignmentsFor):
// 가장 일찍 시작하는 사람들 = 오픈, 가장 늦게 끝나는 사람들 = 마감, 나머지 = 미들. 한 명이면 오픈이자 마감.
// 조 시각을 정해 둔 지점(CREW_TIMES)은 그 시각으로 나눈다 — 출근 시각이 가장 가까운 조. 이 경우 한 사람은 한 조에만 든다.
// 화면에 보이는 근무(계획 · 실제 보기 그대로)로 계산한다 — 체크리스트는 배포된 실제 근무 기준이라 작성 중인 주는 다를 수 있다.

export type CrewKey = 'open' | 'middle' | 'close';
export const CREW_KEYS: CrewKey[] = ['open', 'middle', 'close'];
export const CREW_LABEL: Record<CrewKey, string> = { open: '오픈', middle: '미들', close: '마감' };

/**
 * 지점별 조 시각(2026-12-29 대표 지정) — [출근, 퇴근] 시. 주말 = 토 · 일 · 공휴일, 양재천은 금요일도(공휴일은 주말처럼 운영한다 — 같은 날 대표 지시. 기준은 lib/schedule/hours dayKind).
 * 양재천: 평일 오픈 7–16 · 마감 10–19 / 주말 오픈 7–16 · 미들 10–19 · 마감 13–22.
 * 판교: 평일은 양재천 평일과 같다 / 주말 오픈 9–18 · 마감 10–19.
 * 여기 없는 지점은 가장 일찍 = 오픈, 가장 늦게 = 마감 규칙을 쓴다. 체크리스트 담당(lib/checklist)은 이 표를 쓰지 않는다.
 */
type CrewTimes = Partial<Record<CrewKey, [number, number]>>;
const WEEKDAY: CrewTimes = { open: [7, 16], close: [10, 19] };
const CREW_TIMES: Partial<Record<StoreId, { weekday: CrewTimes; weekend: CrewTimes }>> = {
  pangyo: {
    weekday: WEEKDAY,
    weekend: { open: [9, 18], close: [10, 19] },
  },
  yangjae: {
    weekday: WEEKDAY,
    weekend: { open: [7, 16], middle: [10, 19], close: [13, 22] },
  },
};
export interface CrewDef {
  key: CrewKey;
  start: number; // 조의 출근 시각(분)
}
/** 그 지점 · 그날의 조 시각 — 정해 두지 않은 지점은 null */
export function crewDefsFor(store: StoreId, date: string): CrewDef[] | null {
  const t = CREW_TIMES[store];
  if (!t) return null;
  const times = dayKind(date, store) ? t.weekend : t.weekday;
  return CREW_KEYS.filter((k) => times[k]).map((k) => ({ key: k, start: times[k]![0] * 60 }));
}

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
 * defs 를 주면(조 시각을 정해 둔 지점) 출근 시각이 가장 가까운 조에 넣는다 — 같은 거리면 앞 조.
 */
export function crewsOfDay(dayShifts: Shift[], nameOf: (id: number) => string, planShifts?: Shift[], defs?: CrewDef[] | null): DayCrews {
  const by = spansOf(dayShifts);
  const plan = planShifts ? spansOf(planShifts) : null;
  const at = (p: PersonSpan) => plan?.get(p.id) ?? p;
  const people = Array.from(by.values()).sort((a, b) => at(a).start - at(b).start || at(a).end - at(b).end || nameOf(a.id).localeCompare(nameOf(b.id), 'ko'));
  if (!people.length) return { open: [], middle: [], close: [] };
  if (defs?.length) {
    const out: DayCrews = { open: [], middle: [], close: [] };
    for (const p of people) {
      const near = defs.reduce((best, d) => (Math.abs(d.start - at(p).start) < Math.abs(best.start - at(p).start) ? d : best));
      out[near.key].push(p);
    }
    return out;
  }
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

export interface RosterRow {
  key: CrewKey;
  person: PersonSpan;
}
/**
 * 화면에 사람을 줄 세우는 묶음(2026-12-30 대표 선택 1안) — 정규 → 파트타임. 묶음 안은 crewRows 순서 그대로(조 → 출근 → 퇴근 → 이름). 빈 묶음은 뺀다.
 * 일 · 주 · 월 보기가 같이 쓴다. 휴가자는 이 뒤에 각 화면이 회색으로 잇는다.
 */
export function rosterGroups(crews: DayCrews, isPartTime: (id: number) => boolean): { partTime: boolean; rows: RosterRow[] }[] {
  const all = crewRows(crews).flatMap(({ key, people }) => people.map((person) => ({ key, person })));
  return [false, true].map((partTime) => ({ partTime, rows: all.filter((r) => isPartTime(r.person.id) === partTime) })).filter((g) => g.rows.length > 0);
}

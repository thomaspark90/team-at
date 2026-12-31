import { addDays } from '@/lib/teaching/kst';
import { effectiveActual, fmtSegment, weekStartOf } from './time';
import type { Shift, WeekData } from './types';
import type { StoreId } from '@/lib/types';

// 근무표 월 보기(2026-12-16 대표 선택 A안) — 주 API 응답을 달력 한 장으로 모은다. 순수 함수.

/** 'YYYY-MM' 을 n 달 옮긴다. */
export const shiftMonth = (month: string, n: number): string =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

/** 그 달이 걸치는 주들의 월요일. */
export function monthWeeks(month: string): string[] {
  const end = `${shiftMonth(month, 1)}-01`;
  const out: string[] = [];
  for (let w = weekStartOf(`${month}-01`); w < end; w = addDays(w, 7)) out.push(w);
  return out;
}

export interface DayPerson {
  staffId: number;
  name: string;
  time: string; // '8–17', 나눠 일하면 '8–12, 17–21'
}

/** 날짜별 근무(시각 있는 것만) — 조 나누기 · 시간 막대용. 기준은 peopleByDay 와 같다. */
export function shiftsByDay(weeks: WeekData[], store: StoreId): Map<string, Shift[]> {
  const out = new Map<string, Shift[]>();
  for (const w of weeks) {
    const shifts = effectiveActual(w.shifts.filter((s) => s.store === store), () => true).filter((s) => !s.isOff && s.start != null && s.end != null);
    for (const d of w.days) out.set(d, shifts.filter((s) => s.date === d));
  }
  return out;
}

export interface ElsewhereSpan {
  store: StoreId;
  start: number;
  end: number;
}
/**
 * 날짜별 — 그 사람이 다른 지점에서 하는 근무(2026-12-31 대표 선택 · 두 지점 시안 2안 「점선」).
 * 「내 스케줄」을 켠 두 지점 근무자에게 지금 보는 지점의 근무표 위에 점선 막대로 얹는다. 기준은 shiftsByDay 와 같다(실제 기록 우선, 쉬었음 제외).
 */
export function elsewhereByDay(weeks: WeekData[], store: StoreId, staffId: number): Map<string, ElsewhereSpan[]> {
  const out = new Map<string, ElsewhereSpan[]>();
  for (const w of weeks) {
    const shifts = effectiveActual(w.shifts.filter((s) => s.store !== store && s.staffId === staffId), () => true).filter(
      (s): s is Shift & { start: number; end: number } => !s.isOff && s.start != null && s.end != null,
    );
    for (const s of shifts.sort((a, b) => a.start - b.start)) out.set(s.date, [...(out.get(s.date) ?? []), { store: s.store, start: s.start, end: s.end }]);
  }
  return out;
}

export interface DayAway {
  staffId: number;
  name: string;
}
/** 날짜별 휴가자(2026-12-30) — 이름순. 그날 이 지점에서 근무한 사람은 뺀다(근무자 줄에 이미 있다). */
export function awayByDay(weeks: WeekData[], store: StoreId): Map<string, DayAway[]> {
  const working = shiftsByDay(weeks, store);
  const out = new Map<string, DayAway[]>();
  for (const w of weeks) {
    const nameOf = new Map(w.staff.map((s) => [s.id, s.name]));
    for (const a of w.away ?? []) {
      if (!nameOf.has(a.staffId) || working.get(a.date)?.some((s) => s.staffId === a.staffId)) continue;
      const list = out.get(a.date) ?? [];
      if (!list.some((p) => p.staffId === a.staffId)) list.push({ staffId: a.staffId, name: nameOf.get(a.staffId)! });
      out.set(a.date, list);
    }
  }
  out.forEach((list) => list.sort((a, b) => a.name.localeCompare(b.name, 'ko')));
  return out;
}

/** 날짜별 근무자 — 출근이 빠른 순. 실제 기록이 있으면 그것, 없으면 계획(직원 응답에는 배포된 계획만 온다). */
export function peopleByDay(weeks: WeekData[], store: StoreId): Map<string, DayPerson[]> {
  const out = new Map<string, DayPerson[]>();
  for (const w of weeks) {
    const nameOf = new Map(w.staff.map((s) => [s.id, s.name]));
    const shifts = effectiveActual(w.shifts.filter((s) => s.store === store), () => true).filter(
      (s): s is Shift & { start: number; end: number } => !s.isOff && s.start != null && s.end != null,
    );
    for (const d of w.days) {
      const day = shifts.filter((s) => s.date === d).sort((a, b) => a.start - b.start);
      const ids = Array.from(new Set(day.map((s) => s.staffId)));
      out.set(d, ids.map((id) => ({ staffId: id, name: nameOf.get(id) ?? '', time: day.filter((s) => s.staffId === id).map((s) => fmtSegment(s)).join(', ') })));
    }
  }
  return out;
}

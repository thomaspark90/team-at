import { addDays } from '@/lib/teaching/kst';
import type { Segment, Shift, StaffRole } from './types';

// 스케줄 순수 계산 — 시각은 0시 기준 분(int), 날짜는 KST 벽시계 'YYYY-MM-DD'.

export const STEP_MIN = 30;

/** 근무 입력 버튼. 시트 2026-10월 패턴 기준. */
/** 근무 파트 초기값 — 실제 값은 지점별 finance.schedule_shift_presets(마이그레이션 시드도 이 값). 표가 비었을 때의 대체. */
export const SHIFT_PRESETS: { label: string; start: number; end: number }[] = [
  { label: '오픈', start: 7 * 60, end: 16 * 60 },
  { label: '오전 파트', start: 7 * 60, end: 14 * 60 },
  { label: '마감', start: 10 * 60, end: 19 * 60 },
  { label: '야간', start: 13 * 60, end: 22 * 60 },
  { label: '주말 긴 근무', start: 11 * 60, end: 22 * 60 },
  { label: '저녁 파트', start: 17 * 60, end: 22 * 60 },
];

/** 주는 월요일 시작 · 일요일 끝(2026-12-15 대표 지시 — 예전엔 화~월). schedule_weeks.week_start 는 월요일 날짜. */
export function weekStartOf(ymd: string): string {
  const dow = new Date(ymd + 'T00:00:00Z').getUTCDay(); // 0=일 1=월 …
  return addDays(ymd, -((dow + 6) % 7));
}

export const weekDays = (weekStart: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

/** 420 → '7', 450 → '7:30' */
export const fmtMin = (m: number): string => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}:${String(r).padStart(2, '0')}` : String(h);
};

export const fmtSegment = (s: Segment): string => `${fmtMin(s.start)}–${fmtMin(s.end)}`;

/** 시:분을 늘 다 쓰는 표기(17:00 · 7:30) — 추가근무 · 근무 정리 · 월말 확인처럼 시각을 글로 읽는 곳(2026-12-29 대표 지시). 근무표 칸처럼 좁은 곳은 fmtMin(17). */
export const fmtClock = (m: number): string => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export const fmtClockSegment = (s: Segment): string => `${fmtClock(s.start)}–${fmtClock(s.end)}`;

/** 입력 구간 검사 — 오류 문구 또는 null. */
export function segmentError(segments: Segment[]): string | null {
  for (const s of segments) {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end)) return '시간이 올바르지 않습니다.';
    if (s.start < 0 || s.end > 1440 || s.start >= s.end) return '종료 시각은 시작보다 늦어야 합니다.';
    if (s.start % STEP_MIN || s.end % STEP_MIN) return '시간은 30분 단위로 넣어주세요.';
  }
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start < sorted[i - 1].end) return '같은 날 근무 구간이 겹칩니다.';
  }
  return null;
}

const hasTime = (s: Shift): s is Shift & Segment => !s.isOff && s.start != null && s.end != null;

/** 휴게 포함 근무시간(시간 단위). */
export const hoursOf = (shifts: Shift[]): number =>
  shifts.reduce((sum, s) => (hasTime(s) ? sum + (s.end - s.start) / 60 : sum), 0);

/**
 * 실제 근무 — 사람·날짜·지점에 실제 행이 있으면 그것(쉬었음 포함), 없으면 계획 그대로.
 * 운영진은 계획과 달라진 것만 기록한다. 작성 중인 주의 계획은 근무한 것으로 치지 않는다.
 */
export function effectiveActual(shifts: Shift[], isPublished: (s: Shift) => boolean): Shift[] {
  const key = (s: Shift) => `${s.date}|${s.store}|${s.staffId}`;
  const actual = shifts.filter((s) => s.kind === 'actual');
  const recorded = new Set(actual.map(key));
  return [...actual, ...shifts.filter((s) => s.kind === 'plan' && !recorded.has(key(s)) && isPublished(s))];
}

/** 시간대별 근무자 id — 30분이라도 걸치면 그 시간 칸에 넣는다(사람 중복 제외). */
export function hourlyStaff(shifts: Shift[], fromHour: number, toHour: number): number[][] {
  return Array.from({ length: toHour - fromHour }, (_, i) => {
    const h = (fromHour + i) * 60;
    return Array.from(new Set(shifts.filter((s) => hasTime(s) && s.start < h + 60 && s.end > h).map((s) => s.staffId)));
  });
}

/** 주 이름 — 두 값 모두 그 주 월요일(YYYY-MM-DD). */
export function weekLabel(week: string, now: string): string {
  const n = Math.round((Date.parse(week) - Date.parse(now)) / (7 * 86400000));
  if (n === 0) return '이번 주';
  if (n === 1) return '다음 주';
  if (n === -1) return '지난주';
  return n > 0 ? `${n}주 뒤` : `${-n}주 전`;
}

/** 시간대별 표에 보일 시간 — open 시부터(더 이른 출근이 있으면 그때부터, from 까지) 마지막 퇴근 시각까지. 근무가 없으면 open~to. */
export function hourRange(shifts: Shift[], from: number, open: number, to: number): [number, number] {
  const timed = shifts.filter(hasTime);
  const a = Math.max(from, Math.min(open, Math.floor(Math.min(...timed.map((s) => s.start)) / 60)));
  const b = Math.min(to, Math.ceil(Math.max(...timed.map((s) => s.end)) / 60));
  return timed.length > 0 && a < b ? [a, b] : [open, to];
}

/** 근무표 이름 칸 폭(px) — 가장 긴 이름에 맞춘다(본문 16.5px, 영문·숫자는 좁게). 너무 긴 이름은 112px 에서 자른다. */
export function nameColumnWidth(people: { name: string; employment?: string | null }[]): number {
  const widths = people.map((p) => Array.from(p.name).reduce((w, c) => w + (c.charCodeAt(0) < 0x1100 ? 10 : 16), 0) + (p.employment === 'part_time' ? 20 : 0));
  return Math.min(112, Math.max(40, ...widths) + 8);
}

/** 하루 근무자 줄 순서 — 출근 시각 빠른 사람부터, 같으면 이름순. 시간대별 표에서 사람마다 줄을 고정하는 데 쓴다. */
export function laneOrder(shifts: Shift[], nameOf: (id: number) => string): number[] {
  const start = new Map<number, number>();
  for (const s of shifts) {
    if (!hasTime(s)) continue;
    start.set(s.staffId, Math.min(start.get(s.staffId) ?? Infinity, s.start));
  }
  return Array.from(start.entries())
    .sort((a, b) => a[1] - b[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), 'ko'))
    .map(([id]) => id);
}

/** 시간대별 역할 인원 — 역할을 여러 개 가진 사람은 각 역할 줄에 모두 센다(배치 가능 인원). 역할이 없으면 '미지정'. */
export function roleCountsOf(ids: number[], rolesOf: Map<number, StaffRole[]>, roleKeys: string[]): Record<string, number[]> {
  const out = Object.fromEntries([...roleKeys, 'none'].map((k) => [k, [] as number[]])) as Record<string, number[]>;
  for (const id of ids) {
    const roles = (rolesOf.get(id) ?? []).filter((r) => roleKeys.includes(r)); // 지워진 역할은 세지 않는다
    if (roles.length === 0) out.none.push(id);
    for (const r of roles) out[r].push(id);
  }
  return out;
}

/** 재직으로 표시됐는데 오래 근무가 없는 사람 — 재직 여부 확인 안내용. 기록이 아예 없으면(신규) 대상 아님. */
export function needsActiveCheck(active: boolean, lastWorked: string | null, today: string, days = 30): boolean {
  if (!active || !lastWorked) return false;
  return lastWorked < addDays(today, -days);
}

/** 잔여 연차 = 총개수 − 기준일 이후 연차 사용. 총개수 미입력이면 null. */
export function leaveRemaining(
  total: number | null,
  asOf: string | null,
  records: { type: string; date: string }[],
): number | null {
  if (total == null) return null;
  return total - records.filter((r) => r.type === 'annual' && (!asOf || r.date >= asOf)).length;
}

/** 대체 잔여 = 대체근무 − 대체휴무. */
export const substituteBalance = (records: { type: string }[]): number =>
  records.filter((r) => r.type === 'sub_worked').length - records.filter((r) => r.type === 'sub_off').length;

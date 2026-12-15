import { NAME_ALIASES } from './sheet-parse';
import { STEP_MIN } from './time';
import type { Staff } from './types';

// 스케줄 이미지 판독 결과 → 확인 화면 행 (2026-12-15, 나은님 스케줄 이미지 자동 읽기).
// 순수 함수만 — 판독은 image-scan.ts, 저장은 /api/garden-schedule/scan/apply.
// 원칙: 이미 계획이 있는 칸은 덮어쓰지 않는다(대표 지시). 확인 화면에서 건너뜀으로 표시하고 저장 API 도 다시 거른다.

/** 판독기가 돌려주는 한 칸 — 사람 한 명·하루 한 구간. */
export interface ScanEntry {
  name: string; // 이미지에 적힌 이름 그대로
  date: string | null; // YYYY-MM-DD
  start: string | null; // HH:MM
  end: string | null;
  off: boolean; // 휴무·OFF 표기
  raw: string; // 칸에 적힌 원문(예: "7-16", "오픈")
}

export type ScanStatus = 'ok' | 'unknown' | 'exists' | 'off' | 'invalid' | 'outside' | 'duplicate';

export const SCAN_STATUS_LABEL: Record<ScanStatus, string> = {
  ok: '저장',
  unknown: '명부에 없는 이름',
  exists: '기존 계획 있음 · 건너뜀',
  off: '휴무',
  invalid: '시간 확인',
  outside: '이번 주 밖',
  duplicate: '구간 겹침',
};

/** 확인 화면 한 줄 — 사람이 고칠 수 있는 값만 담는다. */
export interface ScanRow {
  id: number;
  name: string; // 원문 이름
  staffId: number | null;
  date: string | null;
  start: number | null; // 0시 기준 분
  end: number | null;
  off: boolean;
  raw: string;
  include: boolean; // 사람이 뺄 수 있다
}

/** 'HH:MM' / 'H' / 'H:MM' → 분. 24:00 까지 허용. */
export function toMin(t: string | null | undefined): number | null {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec((t ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2] ?? 0);
  if (h > 24 || mm > 59 || (h === 24 && mm > 0)) return null;
  return h * 60 + mm;
}

export const fmtHm = (m: number | null): string | null =>
  m == null ? null : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * 이미지 속 이름 → 명부 id. 순서: 정확히 같음 → 시트 줄임말 사전 → 성 뺀 이름(예: '나은'→'장나은')이 한 명일 때.
 * 비슷한 이름이 둘 이상이면 고르지 않는다(사람이 확인 화면에서 고른다).
 */
export function matchStaff(name: string, staff: Pick<Staff, 'id' | 'name' | 'active'>[]): number | null {
  const n = name.replace(/\s+/g, '').replace(/(님|씨|매니저|쌤)$/, '');
  if (!n) return null;
  const active = staff.filter((s) => s.active);
  const exact = active.filter((s) => s.name === n || s.name === NAME_ALIASES[n]);
  if (exact.length === 1) return exact[0].id;
  if (n.length >= 2) {
    const given = active.filter((s) => s.name.length > n.length && s.name.endsWith(n));
    if (given.length === 1) return given[0].id;
  }
  return null;
}

export function rowsFromScan(entries: ScanEntry[], staff: Pick<Staff, 'id' | 'name' | 'active'>[]): ScanRow[] {
  return entries.map((e, i) => {
    const row: ScanRow = {
      id: i,
      name: e.name,
      staffId: matchStaff(e.name, staff),
      date: e.date,
      start: e.off ? null : toMin(e.start),
      end: e.off ? null : toMin(e.end),
      off: e.off,
      raw: e.raw,
      include: true,
    };
    return row;
  });
}

const cellKey = (staffId: number, date: string) => `${staffId}|${date}`;

/**
 * 행 상태 — 확인 화면 색과 저장 여부를 정한다. 'ok' 만 저장 대상.
 * existing: 이 지점에 이미 계획이 있는 '사람|날짜' (덮어쓰지 않는다).
 */
export function statusOf(rows: ScanRow[], days: string[], existing: Set<string>): Map<number, ScanStatus> {
  const out = new Map<number, ScanStatus>();
  const byCell = new Map<string, ScanRow[]>();
  for (const r of rows) {
    if (r.off) out.set(r.id, 'off');
    else if (r.staffId == null) out.set(r.id, 'unknown');
    else if (!r.date || !days.includes(r.date)) out.set(r.id, 'outside');
    else if (existing.has(cellKey(r.staffId, r.date))) out.set(r.id, 'exists');
    else if (r.start == null || r.end == null || r.start >= r.end || r.start % STEP_MIN || r.end % STEP_MIN) out.set(r.id, 'invalid');
    else {
      out.set(r.id, 'ok');
      if (r.include) {
        const k = cellKey(r.staffId, r.date);
        byCell.set(k, [...(byCell.get(k) ?? []), r]);
      }
    }
  }
  // 같은 사람·같은 날 두 구간(분할 근무)은 허용, 시간이 겹치면 둘 다 표시
  for (const list of Array.from(byCell.values())) {
    const sorted = [...list].sort((a, b) => a.start! - b.start!);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].start! < sorted[i - 1].end!) {
        out.set(sorted[i].id, 'duplicate');
        out.set(sorted[i - 1].id, 'duplicate');
      }
    }
  }
  return out;
}

/** 저장할 항목 — 포함된 'ok' 행만. */
export function itemsToSave(rows: ScanRow[], status: Map<number, ScanStatus>) {
  return rows
    .filter((r) => r.include && status.get(r.id) === 'ok')
    .map((r) => ({ staffId: r.staffId!, date: r.date!, start: r.start!, end: r.end! }));
}

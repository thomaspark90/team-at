import type { Segment } from '../types';
import { fmtSegment } from '../time';
import type { ParsedTab } from './parse';

// 시트 탭 ↔ 앱 계획 비교 — 순수 함수. 시트가 기준(2026-12-29 대표 결정):
//  · 시트에 있는 사람은 그 달 이 지점 계획을 시트 값으로 맞춘다(앱에서 고친 칸도 시트 값으로 바뀐다).
//  · 이미 같은 칸은 건드리지 않는다 — 매일 돌아도 바뀐 칸만 쓴다.
//  · 해석 못한 칸(keep)은 그대로 둔다.
//  · 시트에서 빠진 사람: 시트에서 들어온 계획(source=sheet)만 지운다. 앱에서 넣은 계획은 남기고 알린다.
//  · 연차(AL)는 시트에서 넣은 기록(source=sheet)만 관리한다. 앱에서 승인한 연차는 건드리지 않는다.

export interface ExistingShift {
  id: number;
  staffId: number;
  date: string;
  start: number;
  end: number;
  source: string;
}
export interface ExistingLeave {
  id: number;
  staffId: number;
  date: string;
  source: string;
}
export interface SheetChange {
  name: string;
  date: string;
  before: string; // '' = 근무 없음
  after: string;
}
export interface SyncPlan {
  deleteShiftIds: number[];
  insertShifts: { staffId: number; date: string; start: number; end: number }[];
  deleteLeaveIds: number[];
  insertLeaves: { staffId: number; date: string }[];
  changes: SheetChange[];
  problems: string[];
}

const label = (segs: Segment[]) =>
  [...segs]
    .sort((a, b) => a.start - b.start)
    .map(fmtSegment)
    .join(', ');

export function planSync(
  tab: ParsedTab,
  staffIdByName: Map<string, number>,
  nameById: Map<number, string>,
  shifts: ExistingShift[],
  leaves: ExistingLeave[],
): SyncPlan {
  const plan: SyncPlan = { deleteShiftIds: [], insertShifts: [], deleteLeaveIds: [], insertLeaves: [], changes: [], problems: [] };
  const days = new Set(tab.days);
  const byCell = new Map<string, ExistingShift[]>();
  for (const s of shifts) {
    if (!days.has(s.date)) continue;
    const k = `${s.staffId}|${s.date}`;
    byCell.set(k, [...(byCell.get(k) ?? []), s]);
  }
  const leaveByCell = new Map(leaves.map((l) => [`${l.staffId}|${l.date}`, l]));
  const inSheet = new Set<number>();

  for (const row of tab.staff) {
    const staffId = staffIdByName.get(row.name);
    if (staffId == null) continue; // 근무가 하나도 없는 사람은 명부에 만들지 않는다
    inSheet.add(staffId);
    for (const date of tab.days) {
      const c = row.cells[date];
      if (c.kind === 'keep') continue;
      const k = `${staffId}|${date}`;
      const cur = byCell.get(k) ?? [];
      const want = c.kind === 'work' ? c.segments : [];
      const before = label(cur);
      const after = label(want);
      if (before !== after) {
        plan.deleteShiftIds.push(...cur.map((s) => s.id));
        plan.insertShifts.push(...want.map((s) => ({ staffId, date, start: s.start, end: s.end })));
        plan.changes.push({ name: row.name, date, before, after });
      }
      const leave = leaveByCell.get(k);
      if (c.kind === 'leave' && !leave) plan.insertLeaves.push({ staffId, date });
      else if (c.kind !== 'leave' && leave?.source === 'sheet') plan.deleteLeaveIds.push(leave.id);
      else if (c.kind === 'work' && leave) plan.problems.push(`${date} ${row.name} — 앱에는 연차인데 시트는 근무입니다`);
    }
  }

  const leftover = new Set<string>();
  for (const [k, cur] of Array.from(byCell)) {
    const staffId = Number(k.split('|')[0]);
    if (inSheet.has(staffId)) continue;
    const fromSheet = cur.filter((s) => s.source === 'sheet');
    if (fromSheet.length) {
      plan.deleteShiftIds.push(...fromSheet.map((s) => s.id));
      plan.changes.push({ name: nameById.get(staffId) ?? `#${staffId}`, date: cur[0].date, before: label(cur), after: label(cur.filter((s) => s.source !== 'sheet')) });
    }
    if (fromSheet.length < cur.length) leftover.add(nameById.get(staffId) ?? `#${staffId}`);
  }
  if (leftover.size) plan.problems.push(`시트에 없는 사람의 앱 계획이 남아 있습니다: ${Array.from(leftover).join(', ')}`);
  return plan;
}

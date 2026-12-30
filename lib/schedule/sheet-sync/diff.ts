import type { StoreSyncResult } from './run';

// 「지금 시트와 앱이 다른가」 — 공유하기 창이 열릴 때 반영 전인 수정이 있는지 알려 주는 데 쓴다(2026-12-30 대표 지시).
// 미리보기 실행(dryRun) 결과에서 공유하려는 기간에 드는 것만 센다. 순수 계산.

export interface SheetDiff {
  cells: number; // 근무 칸이 다른 수(그 기간)
  leaves: number; // 연차가 다른 수 — 탭(달) 단위로만 알 수 있어, 기간에 걸친 달의 것을 모두 센다
}

export function diffInRange(r: StoreSyncResult, from: string, to: string): SheetDiff {
  const [mFrom, mTo] = [from.slice(0, 7), to.slice(0, 7)];
  let cells = 0;
  let leaves = 0;
  for (const t of r.tabs) {
    cells += t.changes.filter((c) => c.date >= from && c.date <= to).length;
    if (t.month >= mFrom && t.month <= mTo) leaves += t.leavesAdded + t.leavesRemoved;
  }
  return { cells, leaves };
}

/** 경고 한 줄 — 다른 것이 없으면 null */
export function diffLine(d: SheetDiff): string | null {
  const parts = [d.cells ? `근무 ${d.cells}칸` : '', d.leaves ? `연차 ${d.leaves}건` : ''].filter(Boolean);
  return parts.length ? `시트와 다른 곳이 있어요(${parts.join(' · ')}) — 시트 수정이 아직 반영되지 않았습니다` : null;
}

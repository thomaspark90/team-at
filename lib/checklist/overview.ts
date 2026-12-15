import type { SupabaseClient } from '@supabase/supabase-js';
import { kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { loadRules } from './hours';
import { isClosedDay, itemsDue, STORE_START, type ClosedDays } from './logic';
import { loadFrozen, loadItems } from './queries';
import type { ChecklistItem, ShiftType } from './types';

// 체크리스트 현황(2026-12-11) — 지점·조·기간의 날짜별 완수. 읽기 전용이라 체크리스트 탭이 있으면 누구나 전 지점을 본다.
// 그날의 항목: 제출한 날과 고정한 지난 날은 그때 목록(items_snapshot, lib/checklist/freeze), 아니면 지금 항목 중 그날 해당분.
// 기록이 없는 날: 운영 시작(STORE_START) 이후 지난 날은 전부 '안 함', 그 전·휴무·미래는 기록 없음(null).

export interface OverviewItem {
  id: number;
  label: string;
  section: string;
  dueTime?: string | null; // 하는 시각(있을 때만)
  done: boolean;
  byName: string | null;
  at: string | null;
}
export interface OverviewDay {
  date: string;
  items: OverviewItem[] | null; // null = 휴무·운영 전·미래(집계에서 뺀다)
  submitted: boolean;
}

export const MAX_OVERVIEW_DAYS = 42;

/** from~to 의 날짜 목록(양끝 포함) */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z') && out.length < MAX_OVERVIEW_DAYS; t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

type Run = { id: number; date: string; submitted: boolean; snapshot: ChecklistItem[] | null };
type Check = { runId: number; itemId: number; done: boolean; byName: string; at: string };

/** 순수 계산 — 날짜별 항목과 완료 여부. */
export function buildOverview(
  dates: string[],
  ctx: { store: StoreId; today: string; items: ChecklistItem[]; runs: Run[]; checks: Check[]; frozenThrough?: string; closed?: ClosedDays },
): OverviewDay[] {
  const start = STORE_START[ctx.store];
  return dates.map((date) => {
    const run = ctx.runs.find((r) => r.date === date);
    const recordable = (!isClosedDay(ctx.store, date, ctx.closed) || (!!run && date < ctx.today)) && date <= ctx.today && (!!run || (!!start && date >= start));
    if (!recordable) return { date, items: null, submitted: false };
    // 고정한 날인데 목록이 없으면 할 업무가 없던 날 — 지금 목록으로 채우지 않는다
    const kept = run?.submitted || date < ctx.today ? run?.snapshot : null;
    const list = kept ?? (date <= (ctx.frozenThrough ?? '') ? [] : itemsDue(ctx.items, date));
    if (list.length === 0) return { date, items: null, submitted: false };
    const mine = run ? ctx.checks.filter((c) => c.runId === run.id) : [];
    return {
      date,
      submitted: !!run?.submitted,
      items: list.map((i) => {
        const c = mine.find((x) => x.itemId === i.id && x.done);
        return { id: i.id, label: i.label, section: i.section, dueTime: i.dueTime ?? null, done: !!c, byName: c?.byName ?? null, at: c?.at ?? null };
      }),
    };
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadOverview(svc: SupabaseClient, store: StoreId, shiftType: ShiftType, from: string, to: string): Promise<OverviewDay[]> {
  const dates = dateRange(from, to);
  if (dates.length === 0) return [];
  const [items, frozen, { closed }, runsRes] = await Promise.all([
    loadItems(svc, store),
    loadFrozen(svc),
    loadRules(svc),
    svc
      .from('checklist_runs')
      .select('id, work_date, submitted_at, items_snapshot')
      .eq('store', store)
      .eq('shift_type', shiftType)
      .gte('work_date', dates[0])
      .lte('work_date', dates[dates.length - 1]),
  ]);
  if (runsRes.error) throw new Error(runsRes.error.message);
  const runs: Run[] = (runsRes.data ?? []).map((r: any) => ({ id: Number(r.id), date: r.work_date, submitted: !!r.submitted_at, snapshot: r.items_snapshot ?? null }));
  let checks: Check[] = [];
  if (runs.length) {
    const { data, error } = await svc.from('checklist_checks').select('run_id, item_id, status, done_by_name, done_at').in('run_id', runs.map((r) => r.id));
    if (error) throw new Error(error.message);
    checks = (data ?? []).map((c: any) => ({ runId: Number(c.run_id), itemId: Number(c.item_id), done: c.status === 'done', byName: c.done_by_name, at: c.done_at }));
  }
  return buildOverview(dates, { store, today: kstToday(), items: items.filter((i) => i.shiftType === shiftType), runs, checks, frozenThrough: frozen[store], closed });
}

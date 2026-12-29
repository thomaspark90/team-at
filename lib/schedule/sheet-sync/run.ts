import type { SupabaseClient } from '@supabase/supabase-js';
import { STORES, type StoreId } from '@/lib/types';
import { setAccountLeft } from '@/lib/staff/directory';
import { fetchSheetTabs, type SheetTab } from './fetch';
import { monthOfTab, parseTab, type ParsedTab } from './parse';
import { planSync, type SheetChange } from './plan';

// 시트 → 앱 계획 동기화 실행(DB 접근은 여기만). 해석은 parse.ts, 비교는 plan.ts.
// 이번 달과 그 뒤 달의 탭만 본다 — 지난 달 탭은 더 이상 건드리지 않는다.

const UPDATED_BY = 'sheet-sync';
const CHUNK = 200;

export interface TabResult {
  tab: string;
  month: string;
  fatal: string | null;
  changes: SheetChange[];
  overrides: string[];
  leavesAdded: number;
  leavesRemoved: number;
  problems: string[];
}
export interface StoreSyncResult {
  store: StoreId;
  ok: boolean;
  error: string | null;
  addedStaff: string[];
  reactivatedStaff: string[];
  tabs: TabResult[];
}

interface StaffRow {
  id: number;
  name: string;
  active: boolean;
  home_store: string;
  stores: string[] | null;
  user_id: string | null;
}

const works = (tab: ParsedTab, name: string) => {
  const row = tab.staff.find((s) => s.name === name);
  return !!row && Object.values(row.cells).some((c) => c.kind === 'work' || c.kind === 'leave');
};

async function inChunks<T>(items: T[], fn: (part: T[]) => PromiseLike<{ error: { message: string } | null }>) {
  for (let i = 0; i < items.length; i += CHUNK) {
    const { error } = await fn(items.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
  }
}

/** 명부 맞추기 — 시트에서 근무가 있는 이름을 명부에 넣고(없으면 추가, 퇴사면 재직으로), 이 지점을 근무 지점에 넣는다. */
async function ensureStaff(svc: SupabaseClient, store: StoreId, tabs: ParsedTab[], dryRun: boolean, out: StoreSyncResult) {
  const { data, error } = await svc.from('schedule_staff').select('id, name, active, home_store, stores, user_id');
  if (error) throw new Error(error.message);
  const roster = new Map((data as StaffRow[]).map((s) => [s.name, s]));
  const names = Array.from(new Set(tabs.flatMap((t) => t.staff.map((s) => s.name).filter((n) => works(t, n)))));
  let fakeId = -1;
  for (const name of names) {
    const cur = roster.get(name);
    if (!cur) {
      out.addedStaff.push(name);
      if (dryRun) {
        roster.set(name, { id: fakeId--, name, active: true, home_store: store, stores: [store], user_id: null });
        continue;
      }
      const { data: made, error: insErr } = await svc.from('schedule_staff').insert({ name, home_store: store, stores: [store] }).select('id, name, active, home_store, stores, user_id').single();
      if (insErr) throw new Error(insErr.message);
      // 같은 이름의 계정이 있으면 연결(직원 명부의 '추가'와 같은 동작). 이미 다른 사람에게 연결돼 있으면 둔다.
      const { data: p } = await svc.from('profiles').select('user_id').eq('display_name', name).maybeSingle();
      if (p) await svc.from('schedule_staff').update({ user_id: p.user_id }).eq('id', made.id);
      roster.set(name, made as StaffRow);
      continue;
    }
    const stores = cur.stores?.length ? cur.stores : [cur.home_store];
    const patch: Record<string, unknown> = {};
    if (!cur.active) {
      patch.active = true;
      out.reactivatedStaff.push(name);
    }
    if (!stores.includes(store)) patch.stores = [...stores, store];
    if (!Object.keys(patch).length || dryRun) continue;
    const { error: upErr } = await svc.from('schedule_staff').update(patch).eq('id', cur.id);
    if (upErr) throw new Error(upErr.message);
    if (patch.active && cur.user_id) await setAccountLeft(svc, cur.user_id, false);
  }
  return roster;
}

export async function syncStore(
  svc: SupabaseClient,
  store: StoreId,
  spreadsheetId: string,
  today: string,
  opts: { dryRun?: boolean; tabs?: SheetTab[] } = {},
): Promise<StoreSyncResult> {
  const dryRun = !!opts.dryRun;
  const out: StoreSyncResult = { store, ok: true, error: null, addedStaff: [], reactivatedStaff: [], tabs: [] };
  try {
    const sheetTabs = opts.tabs ?? (await fetchSheetTabs(spreadsheetId));
    const parsed = sheetTabs
      .map((t) => ({ name: t.name, month: monthOfTab(t.name), rows: t.rows }))
      .filter((t): t is { name: string; month: string; rows: string[][] } => !!t.month && t.month >= today.slice(0, 7))
      .map((t) => ({ name: t.name, tab: parseTab(t.rows, t.month) }));
    const good = parsed.filter((p) => !p.tab.fatal).map((p) => p.tab);
    const roster = await ensureStaff(svc, store, good, dryRun, out);
    const idByName = new Map(Array.from(roster.values()).map((s) => [s.name, s.id]));
    const nameById = new Map(Array.from(roster.values()).map((s) => [s.id, s.name]));

    for (const { name, tab } of parsed) {
      const res: TabResult = { tab: name, month: tab.month, fatal: tab.fatal, changes: [], overrides: tab.overrides, leavesAdded: 0, leavesRemoved: 0, problems: [...tab.problems] };
      out.tabs.push(res);
      if (tab.fatal) continue;
      const from = tab.days[0];
      const to = tab.days[tab.days.length - 1];
      const [shiftsRes, leavesRes] = await Promise.all([
        svc.from('schedule_shifts').select('id, staff_id, work_date, start_min, end_min, source').eq('store', store).eq('kind', 'plan').gte('work_date', from).lte('work_date', to),
        svc.from('leave_records').select('id, staff_id, leave_date, source').eq('type', 'annual').gte('leave_date', from).lte('leave_date', to),
      ]);
      if (shiftsRes.error) throw new Error(shiftsRes.error.message);
      if (leavesRes.error) throw new Error(leavesRes.error.message);
      // 근무가 없는 사람(예: 다른 지점 표시만 있는 줄)도 명부에 있으면 시트 기준으로 맞춘다
      const plan = planSync(
        tab,
        idByName,
        nameById,
        (shiftsRes.data ?? []).map((r) => ({ id: Number(r.id), staffId: Number(r.staff_id), date: r.work_date as string, start: r.start_min as number, end: r.end_min as number, source: r.source as string })),
        (leavesRes.data ?? []).map((r) => ({ id: Number(r.id), staffId: Number(r.staff_id), date: r.leave_date as string, source: r.source as string })),
      );
      res.changes = plan.changes;
      res.leavesAdded = plan.insertLeaves.length;
      res.leavesRemoved = plan.deleteLeaveIds.length;
      res.problems.push(...plan.problems);
      if (dryRun) continue;

      await inChunks(plan.deleteShiftIds, (ids) => svc.from('schedule_shifts').delete().in('id', ids));
      await inChunks(
        plan.insertShifts.map((s) => ({ work_date: s.date, store, staff_id: s.staffId, kind: 'plan', start_min: s.start, end_min: s.end, source: 'sheet', updated_by: UPDATED_BY })),
        (rows) => svc.from('schedule_shifts').insert(rows),
      );
      await inChunks(plan.deleteLeaveIds, (ids) => svc.from('leave_records').delete().in('id', ids));
      await inChunks(
        plan.insertLeaves.map((l) => ({ staff_id: l.staffId, leave_date: l.date, type: 'annual', note: '시트 동기화', source: 'sheet' })),
        (rows) => svc.from('leave_records').insert(rows),
      );
    }
  } catch (e) {
    out.ok = false;
    out.error = e instanceof Error ? e.message : String(e);
  }
  return out;
}

const storeLabel = (id: StoreId) => STORES.find((s) => s.id === id)?.label ?? id;

/** 푸시 · 기록에 쓰는 한 줄 요약. 바뀐 것도 확인할 것도 없으면 null. */
export function summaryLine(r: StoreSyncResult): string | null {
  if (!r.ok) return `${storeLabel(r.store)}: 실패 — ${r.error}`;
  const changed = r.tabs.reduce((n, t) => n + t.changes.length, 0);
  const leaves = r.tabs.reduce((n, t) => n + t.leavesAdded + t.leavesRemoved, 0);
  const problems = r.tabs.reduce((n, t) => n + t.problems.length + (t.fatal ? 1 : 0), 0);
  const parts = [
    changed ? `${changed}칸 변경` : '',
    leaves ? `연차 ${leaves}건` : '',
    r.addedStaff.length ? `명부 추가 ${r.addedStaff.join('·')}` : '',
    r.reactivatedStaff.length ? `재직 복귀 ${r.reactivatedStaff.join('·')}` : '',
    problems ? `확인 필요 ${problems}건` : '',
  ].filter(Boolean);
  return parts.length ? `${storeLabel(r.store)}: ${parts.join(', ')}` : null;
}

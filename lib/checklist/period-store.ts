import type { SupabaseClient } from '@supabase/supabase-js';
import { kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { canManageStore, isDeviceFor, recordedBy, type ChecklistActor } from './access';
import { canPickOnDevice, canTakeOver } from './assignment';
import { loadCrews } from './crew';
import { loadRules } from './hours';
import { CREW_ASSIGNMENT, deadlineOf, isClosedDay, isEnabledStore, isPastDeadline, kstHm, shiftDeadline, STORE_START } from './logic';
import { canClear, dropStale, hasPeriod, occurrences, periodRange, taskKey, type DayRun, type Period, type PeriodCheck, type PeriodData, type PeriodList, type PeriodTask } from './period';
import { loadFrozen, loadItems } from './queries';

// 주간 · 월간 업무의 조회 · 저장 · 권한(2026-12-16). 업무는 오픈 · 마감 업무와 같은 checklist_items 에 있다.
// 여기서의 체크는 조를 따지지 않는다 — 그 지점 직원과 그날 그 지점 근무자(지원 포함) 누구나.
// 그날 장이 아직 열려 있으면(오늘 제출 전 · 다가올 날) 그 장에 체크하고, 이미 닫혔으면 checklist_late_checks 에 따로 남겨 제출 기록을 바꾸지 않는다.

/** 이 계정이 이 지점의 주간 · 월간 업무를 체크할 수 있는가. 공용 기기는 이름을 고른 뒤 periodRecorder 가 다시 본다 */
export async function canCheckPeriod(a: ChecklistActor, store: StoreId): Promise<boolean> {
  if (!hasPeriod(store)) return false;
  if (isDeviceFor(a, store)) return true;
  if (!a.editor && !isEnabledStore(store)) return false;
  if (canTakeOver(a, store)) return true;
  if (a.staffId == null || !a.staff?.active) return false;
  return (await loadCrews(a.svc, kstToday())).onDuty(store).has(a.staffId);
}

/** 기록에 남길 사람 — 체크할 수 없으면 문구 */
export async function periodRecorder(a: ChecklistActor, store: StoreId, picked: unknown): Promise<{ name: string; staffId: number | null } | { error: string; status: number }> {
  if (!(await canCheckPeriod(a, store))) return { error: '이 지점 직원만 체크할 수 있습니다.', status: 403 };
  const by = await recordedBy(a, store, picked, { anyStore: true });
  if ('error' in by) return { error: by.error, status: 400 };
  if (isDeviceFor(a, store)) {
    const crews = await loadCrews(a.svc, kstToday());
    const who = by.staffId == null ? undefined : crews.people.get(by.staffId);
    if (!who || !canPickOnDevice(who, store, crews.onDuty(store))) return { error: '이 지점 근무자 이름을 먼저 골라 주세요.', status: 403 };
  }
  return by;
}

const CHECK_COLS = 'id, item_id, photo_path, photo_deleted_at, done_by_name, done_at';

/* eslint-disable @typescript-eslint/no-explicit-any */
const toPeriodCheck = (r: any, source: PeriodCheck['source'], open: boolean, today: string, editor: boolean): PeriodCheck => {
  const doneOn = kstToday(new Date(r.done_at));
  return { id: Number(r.id), source, byName: r.done_by_name, doneAt: r.done_at, doneOn, hasPhoto: !!r.photo_path, photoExpired: !!r.photo_deleted_at, clearable: open && canClear({ doneOn }, today, editor) };
};

/** 그날 그 조의 장에 아직 체크할 수 있는가 — 다가올 날, 또는 오늘이고 제출 전 · 기한 전 */
type IsOpen = (due: string, shiftType: string) => boolean;

async function load(a: ChecklistActor, store: StoreId): Promise<{ data: PeriodData; isOpen: IsOpen }> {
  const { svc, editor } = a;
  const today = kstToday();
  const [week, month] = [periodRange('week', today), periodRange('month', today)];
  const from = week.start < month.start ? week.start : month.start;
  const to = week.end > month.end ? week.end : month.end;
  const [items, rules, frozen, crews, canCheck, runsRes] = await Promise.all([
    loadItems(svc, store),
    loadRules(svc),
    loadFrozen(svc),
    loadCrews(svc, today),
    canCheckPeriod(a, store),
    svc.from('checklist_runs').select('id, work_date, shift_type, submitted_at, items_snapshot').eq('store', store).gte('work_date', from).lte('work_date', to),
  ]);
  if (runsRes.error) throw new Error(runsRes.error.message);
  const rows = (runsRes.data ?? []) as any[];
  const runs: DayRun[] = rows.map((r) => ({ date: r.work_date, shiftType: r.shift_type, submitted: !!r.submitted_at, snapshot: r.items_snapshot ?? null }));
  const defs = crews.shifts.filter((d) => d.store === store);
  const live = items.filter((i) => defs.some((d) => d.key === i.shiftType && !d.deleted));
  const found = (period: Period) =>
    occurrences({ period, today, items: live, runs, frozenThrough: frozen[store] ?? '', start: STORE_START[store] ?? today, isClosed: (d) => isClosedDay(store, d, rules.closed) });
  const byPeriod = { week: found('week'), month: found('month') };

  const ids = Array.from(new Set([...byPeriod.week, ...byPeriod.month].map((o) => o.item.id)));
  const runIds = rows.map((r) => r.id);
  const none = Promise.resolve({ data: [] as any[], error: null });
  const [checksRes, lateRes] = await Promise.all([
    ids.length && runIds.length ? svc.from('checklist_checks').select(`run_id, ${CHECK_COLS}`).eq('status', 'done').in('item_id', ids).in('run_id', runIds) : none,
    ids.length ? svc.from('checklist_late_checks').select(`due_on, ${CHECK_COLS}`).in('item_id', ids).gte('due_on', from).lte('due_on', to) : none,
  ]);
  if (checksRes.error) throw new Error(checksRes.error.message);
  if (lateRes.error) throw new Error(lateRes.error.message);

  const isOpen: IsOpen = (due, shiftType) => {
    if (due !== today) return due > today;
    const def = defs.find((d) => d.key === shiftType);
    if (!def || runs.some((r) => r.date === due && r.shiftType === shiftType && r.submitted)) return false;
    const limit = shiftDeadline(def.rule, deadlineOf(rules.deadlines, store, today), CREW_ASSIGNMENT ? crews.of(store, shiftType).offAt : null);
    return !isPastDeadline(limit, today, today, kstHm());
  };
  const checkOf = (itemId: number, due: string, shiftType: string): PeriodCheck | null => {
    const run = rows.find((r) => r.work_date === due && r.shift_type === shiftType);
    const own = run && (checksRes.data as any[]).find((c) => c.run_id === run.id && Number(c.item_id) === itemId);
    if (own) return toPeriodCheck(own, 'run', isOpen(due, shiftType), today, editor);
    const later = (lateRes.data as any[]).find((c) => c.due_on === due && Number(c.item_id) === itemId);
    return later ? toPeriodCheck(later, 'late', true, today, editor) : null;
  };
  const order = (shiftType: string) => defs.findIndex((d) => d.key === shiftType);
  const liveIds = new Set(live.filter((i) => i.active).map((i) => i.id));
  const list = (period: Period, range: { start: string; end: string }): PeriodList => ({
    period,
    ...range,
    tasks: dropStale(
      byPeriod[period].map(
        ({ item, due }): PeriodTask => ({
          key: taskKey(item.id, due),
          itemId: item.id,
          due,
          label: item.label,
          detail: item.detail ?? '',
          photoRequired: item.photoRequired,
          shiftType: item.shiftType,
          shiftName: defs.find((d) => d.key === item.shiftType)?.name ?? '',
          dueTime: item.dueTime ?? null,
          check: checkOf(item.id, due, item.shiftType),
        }),
      ),
      today,
      liveIds,
    ).sort((x, y) => x.due.localeCompare(y.due) || order(x.shiftType) - order(y.shiftType) || (x.dueTime ?? '99').localeCompare(y.dueTime ?? '99') || x.itemId - y.itemId),
  });
  return { data: { store, today, canCheck, editor, canManage: canManageStore(a, store) || a.lockedStores.includes(store), week: list('week', week), month: list('month', month) }, isOpen };
}

export const loadPeriod = async (a: ChecklistActor, store: StoreId): Promise<PeriodData> => (await load(a, store)).data;

/** 이번 주 · 이번 달 목록에 있는 업무 하나와, 체크를 남길 곳 */
export async function findTask(a: ChecklistActor, store: StoreId, itemId: number, due: string): Promise<{ task: PeriodTask; store: StoreId; target: 'run' | 'late' } | null> {
  const { data, isOpen } = await load(a, store);
  const key = taskKey(itemId, due);
  const task = data.week.tasks.find((t) => t.key === key) ?? data.month.tasks.find((t) => t.key === key);
  return task ? { task, store, target: isOpen(due, task.shiftType) ? 'run' : 'late' } : null;
}

/** 완료로 저장 — 다른 사람이 먼저 했으면 그 기록을 그대로 돌려준다(덮어쓰지 않는다) */
export async function saveDone(
  a: ChecklistActor,
  { task, store, target }: NonNullable<Awaited<ReturnType<typeof findTask>>>,
  by: { name: string; staffId: number | null },
  photo?: { path: string; at: string },
): Promise<{ check: PeriodCheck; already: boolean }> {
  if (task.check) return { check: task.check, already: true };
  const { svc } = a;
  const row = {
    item_id: task.itemId,
    photo_path: photo?.path ?? null,
    photo_taken_at: photo?.at ?? null,
    done_by: a.userId,
    done_by_name: by.name,
    done_by_staff_id: by.staffId,
    done_at: new Date().toISOString(),
  };
  const result = (r: any, already: boolean) => ({ check: toPeriodCheck(r, target, true, kstToday(), a.editor), already });
  const save = async (q: PromiseLike<{ data: any; error: { code?: string; message: string } | null }>, again: () => PromiseLike<{ data: any; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (!error) return result(data, false);
    if (error.code !== '23505') throw new Error(error.message);
    const prev = await again();
    if (prev.error) throw new Error(prev.error.message);
    return result(prev.data, true);
  };
  if (target === 'late') {
    return save(svc.from('checklist_late_checks').insert({ ...row, due_on: task.due }).select(CHECK_COLS).single(), () =>
      svc.from('checklist_late_checks').select(CHECK_COLS).eq('item_id', task.itemId).eq('due_on', task.due).single(),
    );
  }
  const run = await svc.from('checklist_runs').upsert({ store, work_date: task.due, shift_type: task.shiftType }, { onConflict: 'store,work_date,shift_type' }).select('id').single();
  if (run.error) throw new Error(run.error.message);
  return save(svc.from('checklist_checks').insert({ ...row, run_id: run.data.id, status: 'done' }).select(CHECK_COLS).single(), () =>
    svc.from('checklist_checks').select(CHECK_COLS).eq('run_id', run.data.id).eq('item_id', task.itemId).single(),
  );
}

/** 체크 취소 — 지운 사진 경로를 돌려준다 */
export async function clearDone(svc: SupabaseClient, check: PeriodCheck): Promise<string | null> {
  const { data, error } = await svc
    .from(check.source === 'run' ? 'checklist_checks' : 'checklist_late_checks')
    .delete()
    .eq('id', check.id)
    .select('photo_path');
  if (error) throw new Error(error.message);
  return (data?.[0]?.photo_path as string | null | undefined) ?? null;
}

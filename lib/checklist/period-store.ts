import type { SupabaseClient } from '@supabase/supabase-js';
import { kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { canManageStore, isDeviceFor, recordedBy, type ChecklistActor } from './access';
import { canPickOnDevice, canTakeOver } from './assignment';
import { loadCrews } from './crew';
import { loadRules } from './hours';
import { isClosedDay, isEnabledStore } from './logic';
import { hasPeriod, isLate, openDaysLeft, periodRange, previousStart, type Period, type PeriodCheck, type PeriodData, type PeriodList } from './period';

// 주간 · 월간 업무의 조회와 권한(2026-12-16). 체크는 조를 따지지 않는다 — 그 지점 직원과 그날 그 지점 근무자(지원 포함) 누구나.

/* eslint-disable @typescript-eslint/no-explicit-any */
export const toPeriodCheck = (r: any): PeriodCheck => ({
  id: Number(r.id),
  byName: r.done_by_name,
  doneAt: r.done_at,
  doneOn: kstToday(new Date(r.done_at)),
  hasPhoto: !!r.photo_path,
  photoExpired: !!r.photo_deleted_at,
});

/** 이 계정이 이 지점의 주간 · 월간 업무를 체크할 수 있는가. 공용 기기는 이름을 고른 뒤 recorder 가 다시 본다 */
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

/** 살아 있는 업무 하나 */
export async function findTask(svc: SupabaseClient, id: number) {
  const { data, error } = await svc.from('checklist_period_tasks').select('id, store, period, label, photo_required').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: number; store: StoreId; period: Period; label: string; photo_required: boolean } | null;
}

export async function loadPeriod(a: ChecklistActor, store: StoreId): Promise<PeriodData> {
  const today = kstToday();
  const { data: tasks, error } = await a.svc
    .from('checklist_period_tasks')
    .select('id, period, label, detail, photo_required, sort_order, created_at')
    .eq('store', store)
    .is('deleted_at', null)
    .order('sort_order')
    .order('id');
  if (error) throw new Error(error.message);
  const rows = (tasks ?? []) as any[];
  const starts = (['week', 'month'] as Period[]).flatMap((p) => [periodRange(p, today).start, previousStart(p, today)]);
  const [checksRes, rules, canCheck] = await Promise.all([
    rows.length
      ? a.svc.from('checklist_period_checks').select('*').in('task_id', rows.map((r) => r.id)).in('period_start', Array.from(new Set(starts)))
      : Promise.resolve({ data: [] as any[], error: null }),
    loadRules(a.svc),
    canCheckPeriod(a, store),
  ]);
  if (checksRes.error) throw new Error(checksRes.error.message);
  const checks = (checksRes.data ?? []) as any[];
  const list = (period: Period): PeriodList => {
    const { start, end } = periodRange(period, today);
    const prev = previousStart(period, today);
    const find = (id: unknown, from: string) => checks.find((c) => Number(c.task_id) === Number(id) && c.period_start === from);
    return {
      period,
      start,
      end,
      daysLeft: openDaysLeft(today, end, (d) => isClosedDay(store, d, rules.closed)),
      tasks: rows
        .filter((r) => r.period === period)
        .map((r) => {
          const check = find(r.id, start);
          return {
            id: Number(r.id),
            label: r.label,
            detail: r.detail ?? '',
            photoRequired: !!r.photo_required,
            sortOrder: r.sort_order,
            late: isLate(kstToday(new Date(r.created_at)), prev, !!find(r.id, prev)),
            check: check ? toPeriodCheck(check) : null,
          };
        }),
    };
  };
  return { store, today, canCheck, editor: a.editor, canManage: canManageStore(a, store), week: list('week'), month: list('month') };
}

/** 완료로 저장 — 다른 사람이 먼저 했으면 그 기록을 그대로 돌려준다(덮어쓰지 않는다) */
export async function saveDone(
  a: ChecklistActor,
  task: { id: number; period: Period },
  by: { name: string; staffId: number | null },
  photo?: { path: string; at: string },
): Promise<{ check: PeriodCheck; already: boolean }> {
  const period_start = periodRange(task.period, kstToday()).start;
  const { data, error } = await a.svc
    .from('checklist_period_checks')
    .insert({
      task_id: task.id,
      period_start,
      photo_path: photo?.path ?? null,
      photo_taken_at: photo?.at ?? null,
      done_by: a.userId,
      done_by_name: by.name,
      done_by_staff_id: by.staffId,
      done_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (!error) return { check: toPeriodCheck(data), already: false };
  if (error.code !== '23505') throw new Error(error.message);
  const { data: prev, error: prevErr } = await a.svc.from('checklist_period_checks').select('*').eq('task_id', task.id).eq('period_start', period_start).single();
  if (prevErr) throw new Error(prevErr.message);
  return { check: toPeriodCheck(prev), already: true };
}

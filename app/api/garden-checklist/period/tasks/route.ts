import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor, type ChecklistActor } from '@/lib/checklist/access';
import { hasPeriod, isPeriod, parseTask } from '@/lib/checklist/period';
import { findTask, loadPeriod } from '@/lib/checklist/period-store';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 주간 · 월간 업무 관리(2026-12-16) — 운영진 또는 그 지점 관리 담당. 바꿀 때마다 그 지점 목록을 통째로 돌려준다.
// POST { store, period, label, detail?, photoRequired? } · PATCH { id, …, period?, deleted?: false } · PUT { store, period, ids } 순서 · DELETE { id }
type Body = Record<string, unknown>;
const DENIED = '이 지점의 체크리스트 관리 담당이 아닙니다.';
const reply = async (a: ChecklistActor, store: StoreId) => NextResponse.json(await loadPeriod(a, store));
const bodyOf = async (req: Request) => (await req.json().catch(() => null)) as Body | null;

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await bodyOf(req);
  if (!b || !isStore(b.store) || !hasPeriod(b.store) || !isPeriod(b.period)) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid(DENIED);
  const cols = parseTask({ label: '', ...b });
  if (typeof cols === 'string') return badRequest(cols);
  const { data: last } = await a.svc.from('checklist_period_tasks').select('sort_order').eq('store', b.store).eq('period', b.period).order('sort_order', { ascending: false }).limit(1).maybeSingle();
  const { error } = await a.svc.from('checklist_period_tasks').insert({ ...cols, store: b.store, period: b.period, sort_order: Number(last?.sort_order ?? 0) + 10, created_by_name: a.name });
  if (error) return dbError(error);
  return reply(a, b.store).catch(dbError);
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await bodyOf(req);
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id)) return badRequest('업무가 올바르지 않습니다.');
  // 되돌리기(deleted:false)는 지운 업무를 찾아야 하므로 findTask 를 쓰지 않는다
  const { data: task, error: findErr } = await a.svc.from('checklist_period_tasks').select('store').eq('id', id).maybeSingle();
  if (findErr) return dbError(findErr);
  if (!task) return badRequest('업무를 찾지 못했습니다.');
  if (!canManageStore(a, task.store)) return forbid(DENIED);
  const cols = parseTask(b);
  if (typeof cols === 'string') return badRequest(cols);
  const { error } = await a.svc
    .from('checklist_period_tasks')
    .update({ ...cols, ...(isPeriod(b.period) ? { period: b.period } : {}), ...(b.deleted === false ? { deleted_at: null, deleted_by_name: null } : {}), updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) return dbError(error);
  return reply(a, task.store as StoreId).catch(dbError);
}

export async function PUT(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await bodyOf(req);
  if (!b || !isStore(b.store) || !isPeriod(b.period) || !Array.isArray(b.ids) || !b.ids.every((n) => Number.isInteger(n))) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid(DENIED);
  const store = b.store;
  const results = await Promise.all((b.ids as number[]).map((id, i) => a.svc.from('checklist_period_tasks').update({ sort_order: (i + 1) * 10 }).eq('id', id).eq('store', store).eq('period', b.period as string)));
  const failed = results.find((r) => r.error);
  if (failed?.error) return dbError(failed.error);
  return reply(a, store).catch(dbError);
}

export async function DELETE(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const id = Number((await bodyOf(req))?.id);
  if (!Number.isInteger(id)) return badRequest('업무가 올바르지 않습니다.');
  try {
    const task = await findTask(a.svc, id);
    if (!task) return badRequest('업무를 찾지 못했습니다.');
    if (!canManageStore(a, task.store)) return forbid(DENIED);
    const now = new Date().toISOString();
    const { error } = await a.svc.from('checklist_period_tasks').update({ deleted_at: now, deleted_by_name: a.name, updated_at: now }).eq('id', id);
    if (error) return dbError(error);
    return await reply(a, task.store);
  } catch (e) {
    return dbError(e as Error);
  }
}

import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoreId } from '@/lib/types';
import { loadRules } from '@/lib/checklist/hours';
import { freezePast } from '@/lib/checklist/freeze';
import { toColumns } from '@/lib/checklist/item-columns';
import { loadShifts } from '@/lib/checklist/shifts';
import { isShiftType } from '@/lib/checklist/types';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor, type ChecklistActor } from '@/lib/checklist/access';
import { loadCategories, loadItems, toItem } from '@/lib/checklist/queries';
import { isStore } from '@/lib/schedule/access';

export const runtime = 'nodejs';

// 항목 관리 — 운영진(전 지점) 또는 그 지점 관리 담당. 문구·주기·사진 필수·보관(active=false)·삭제. 순서는 reorder.
// 고치기 전에 어제까지의 목록을 고정한다(freezePast) — 지난 날 완수율이 바뀌지 않게.
// 삭제는 지난 기록이 참조하므로 행을 남기고 목록에서만 뺀다. PATCH { id, deleted: false } 로 되돌린다.

type Body = Record<string, unknown>;

/** 항목 id → 그 지점을 관리할 수 있으면 지난 날을 고정하고 null, 아니면 오류 응답 */
async function guardItem(a: ChecklistActor, id: number) {
  const { data, error } = await a.svc.from('checklist_items').select('store').eq('id', id).maybeSingle();
  if (error) return dbError(error);
  if (!data) return badRequest('업무를 찾지 못했습니다.');
  if (!canManageStore(a, data.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  try {
    await freezePast(a.svc, data.store);
    return null;
  } catch (e) {
    return dbError(e as Error);
  }
}

/** 그 조의 그 카테고리 맨 끝 자리와 파트 — 파트는 카테고리 단위라 같은 카테고리 업무를 따른다(2026-12-11). 순서가 같으면 나중에 만든 업무가 뒤에 온다 */
async function placeIn(svc: SupabaseClient, store: StoreId, shiftType: string, section: unknown): Promise<{ sort_order: number; category_id: number | null }> {
  const { data, error } = await svc.from('checklist_items').select('section, sort_order, category_id').eq('store', store).eq('shift_type', shiftType).is('deleted_at', null).order('sort_order', { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const peers = rows.filter((r) => r.section === section);
  return { sort_order: peers[0]?.sort_order ?? (rows[0]?.sort_order ?? 0) + 10, category_id: peers.find((r) => r.category_id != null)?.category_id ?? null };
}

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  // 지점을 안 주거나 맡지 않은 지점이면 맡은 첫 지점을 보여준다. 화면은 manageStores 로 지점 버튼을 그린다.
  const asked = new URL(req.url).searchParams.get('store');
  const store = isStore(asked) && canManageStore(a, asked) ? asked : a.manageStores[0];
  if (!store) return forbid('체크리스트 관리 담당으로 지정된 지점이 없습니다.');
  try {
    const [items, categories, rules, shifts] = await Promise.all([loadItems(a.svc, store), loadCategories(a.svc, store), loadRules(a.svc), loadShifts(a.svc, store)]);
    return NextResponse.json({ store, manageStores: a.manageStores, items, categories, deadlines: rules.deadlines[store], manual: rules.manual[store], hours: rules.hours[store], shifts });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = (await req.json().catch(() => null)) as Body | null;
  if (!b || !isStore(b.store) || !isShiftType(b.shiftType)) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  const cols = toColumns({ frequency: 'daily', ...b });
  if (typeof cols === 'string') return badRequest(cols);
  if (!cols.label || !cols.section) return badRequest('카테고리와 업무를 적어주세요.');
  if (!(await loadShifts(a.svc, b.store)).some((s) => s.key === b.shiftType)) return badRequest('없는 조입니다. 새로고침해 주세요.');
  let place: Awaited<ReturnType<typeof placeIn>>;
  try {
    place = await placeIn(a.svc, b.store, b.shiftType, cols.section);
    await freezePast(a.svc, b.store);
  } catch (e) {
    return dbError(e as Error);
  }
  const { data, error } = await a.svc
    .from('checklist_items')
    .insert({ ...place, ...cols, store: b.store, shift_type: b.shiftType, origin: 'app' })
    .select('*')
    .single();
  if (error) return dbError(error);
  return NextResponse.json({ item: toItem(data) });
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = (await req.json().catch(() => null)) as Body | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id)) return badRequest('업무가 올바르지 않습니다.');
  const denied = await guardItem(a, id);
  if (denied) return denied;
  const cols = toColumns(b);
  if (typeof cols === 'string') return badRequest(cols);
  // 조 바꾸기(2026-12-16, 주간 · 월간 업무) — 옮겨 간 조의 그 카테고리 맨 끝으로
  let moved: Record<string, unknown> = {};
  if ('shiftType' in b) {
    const { data: cur, error: curErr } = await a.svc.from('checklist_items').select('store, shift_type, section').eq('id', id).single();
    if (curErr) return dbError(curErr);
    if (cur.shift_type !== b.shiftType) {
      try {
        if (!isShiftType(b.shiftType) || !(await loadShifts(a.svc, cur.store)).some((s) => s.key === b.shiftType)) return badRequest('없는 조입니다. 새로고침해 주세요.');
        moved = { shift_type: b.shiftType, ...(await placeIn(a.svc, cur.store, b.shiftType, cols.section ?? cur.section)) };
      } catch (e) {
        return dbError(e as Error);
      }
    }
  }
  const { data, error } = await a.svc
    .from('checklist_items')
    .update({ ...moved, ...cols, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) return dbError(error);
  return NextResponse.json({ item: toItem(data) });
}

export async function DELETE(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = (await req.json().catch(() => null)) as Body | null;
  const id = Number(b?.id);
  if (!Number.isInteger(id)) return badRequest('업무가 올바르지 않습니다.');
  const denied = await guardItem(a, id);
  if (denied) return denied;
  const now = new Date().toISOString();
  const { error } = await a.svc.from('checklist_items').update({ deleted_at: now, deleted_by_name: a.name, updated_at: now }).eq('id', id);
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}

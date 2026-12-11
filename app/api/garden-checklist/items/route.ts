import { NextResponse } from 'next/server';
import { isDueTime } from '@/lib/checklist/logic';
import { loadShifts } from '@/lib/checklist/shifts';
import { isShiftType } from '@/lib/checklist/types';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor, type ChecklistActor } from '@/lib/checklist/access';
import { loadCategories, loadDeadlines, loadItems, toItem } from '@/lib/checklist/queries';
import { isStore } from '@/lib/schedule/access';

export const runtime = 'nodejs';

// 항목 관리 — 운영진(전 지점) 또는 그 지점 관리 담당. 문구·주기·사진 필수·보관(active=false)·삭제. 순서는 reorder.
// 삭제는 지난 기록이 참조하므로 행을 남기고 목록에서만 뺀다. PATCH { id, deleted: false } 로 되돌린다.

type Body = Record<string, unknown>;

/** 항목 id → 그 지점을 관리할 수 있으면 null, 아니면 오류 응답 */
async function guardItem(a: ChecklistActor, id: number) {
  const { data, error } = await a.svc.from('checklist_items').select('store').eq('id', id).maybeSingle();
  if (error) return dbError(error);
  if (!data) return badRequest('업무를 찾지 못했습니다.');
  return canManageStore(a, data.store) ? null : forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
}

/** 입력값 → DB 컬럼. 준 필드만 바꾼다. 오류면 문구(string). */
function toColumns(b: Body): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  for (const [key, col] of [['section', 'section'], ['label', 'label']] as const) {
    if (key in b) {
      const v = typeof b[key] === 'string' ? (b[key] as string).trim() : '';
      if (!v) return key === 'label' ? '업무를 적어주세요.' : '카테고리를 적어주세요.';
      out[col] = v.slice(0, 120);
    }
  }
  if ('detail' in b) out.detail = typeof b.detail === 'string' ? b.detail.trim().slice(0, 200) : '';
  if ('photoRequired' in b) out.photo_required = b.photoRequired === true;
  // 하는 시각 — 10분 단위, 빈 값이면 지운다
  if ('dueTime' in b) {
    if (b.dueTime == null || b.dueTime === '') out.due_time = null;
    else if (isDueTime(b.dueTime)) out.due_time = b.dueTime;
    else return '시간은 10분 단위로 골라 주세요.';
  }
  if ('active' in b) out.active = b.active === true;
  if (b.deleted === false) {
    out.deleted_at = null;
    out.deleted_by_name = null;
  }
  if ('sortOrder' in b) {
    if (!Number.isInteger(b.sortOrder)) return '순서가 올바르지 않습니다.';
    out.sort_order = b.sortOrder;
  }
  if ('frequency' in b) {
    const f = b.frequency;
    if (f === 'daily') {
      out.frequency = 'daily';
      out.weekday = null;
    } else if (f === 'weekly' || f === 'monthly') {
      const d = b.weekday;
      if (!Number.isInteger(d) || (d as number) < 0 || (d as number) > 6) return '요일을 골라주세요.';
      out.frequency = f;
      out.weekday = d;
      // 매월 몇째 주(1~4, 5=마지막) — 안 보내면 그대로 둔다(새 행은 DB 기본값 1)
      if (f === 'monthly' && 'monthWeek' in b) {
        const w = b.monthWeek;
        if (!Number.isInteger(w) || (w as number) < 1 || (w as number) > 5) return '몇째 주인지 골라주세요.';
        out.month_week = w;
      }
    } else return '주기가 올바르지 않습니다.';
  }
  return out;
}

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  // 지점을 안 주거나 맡지 않은 지점이면 맡은 첫 지점을 보여준다. 화면은 manageStores 로 지점 버튼을 그린다.
  const asked = new URL(req.url).searchParams.get('store');
  const store = isStore(asked) && canManageStore(a, asked) ? asked : a.manageStores[0];
  if (!store) return forbid('체크리스트 관리 담당으로 지정된 지점이 없습니다.');
  try {
    const [items, categories, deadlines, shifts] = await Promise.all([loadItems(a.svc, store), loadCategories(a.svc, store), loadDeadlines(a.svc), loadShifts(a.svc, store)]);
    return NextResponse.json({ store, manageStores: a.manageStores, items, categories, deadlines: deadlines[store], shifts });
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
  // 새 항목은 들어가는 구역의 카테고리를 따른다(카테고리는 구역 단위로 지정 — 2026-12-11). 새 구역이면 비워 첫 카테고리.
  const { data: peer } = await a.svc
    .from('checklist_items')
    .select('category_id')
    .eq('store', b.store)
    .eq('shift_type', b.shiftType)
    .eq('section', cols.section)
    .is('deleted_at', null)
    .not('category_id', 'is', null)
    .limit(1)
    .maybeSingle();
  const { data, error } = await a.svc
    .from('checklist_items')
    .insert({ ...cols, store: b.store, shift_type: b.shiftType, origin: 'app', category_id: peer?.category_id ?? null })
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
  const { data, error } = await a.svc
    .from('checklist_items')
    .update({ ...cols, updated_at: new Date().toISOString() })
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

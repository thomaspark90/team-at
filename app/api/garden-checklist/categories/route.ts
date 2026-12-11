import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { loadCategories, loadItems } from '@/lib/checklist/queries';
import { isShiftType } from '@/lib/checklist/types';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 체크리스트 카테고리 관리(2026-12-11) — 그 지점 관리 담당 또는 운영진. 체크 화면 헤더의 탭이 된다.
// POST   { store, name }                          — 추가(맨 뒤)
// PATCH  { id, name }                             — 이름 바꾸기
// DELETE { id }                                   — 삭제. 그 카테고리의 항목은 첫 카테고리로 간다. 마지막 하나는 못 지운다.
// PUT    { store, shiftType, section, categoryId } — 구역의 카테고리 지정(구역 안 항목 전부)
// 모두 그 지점의 { categories, items } 를 돌려준다.

const MAX = 8;
const nameOf = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 20) : '');

type Actor = Exclude<Awaited<ReturnType<typeof requireChecklistActor>>, NextResponse>;
const reply = async (a: Actor, store: StoreId) => {
  const [categories, items] = await Promise.all([loadCategories(a.svc, store), loadItems(a.svc, store)]);
  return NextResponse.json({ categories, items });
};
const denied = () => forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
const dup = (e: { code?: string; message: string }) => (e.code === '23505' ? badRequest('같은 이름의 카테고리가 이미 있습니다.') : dbError(e));

async function own(a: Actor, id: number) {
  const { data } = await a.svc.from('checklist_categories').select('id, store').eq('id', id).maybeSingle();
  return data && isStore(data.store) && canManageStore(a, data.store) ? (data.store as StoreId) : null;
}

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const name = nameOf(b?.name);
  if (!isStore(b?.store) || !name) return badRequest('카테고리 이름을 적어주세요.');
  if (!canManageStore(a, b.store)) return denied();
  try {
    const cur = await loadCategories(a.svc, b.store);
    if (cur.length >= MAX) return badRequest(`카테고리는 ${MAX}개까지 만들 수 있습니다.`);
    const { error } = await a.svc.from('checklist_categories').insert({ store: b.store, name, sort_order: Math.max(-1, ...cur.map((c) => c.sortOrder)) + 1 });
    if (error) return dup(error);
    return await reply(a, b.store);
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const id = Number(b?.id);
  const name = nameOf(b?.name);
  if (!Number.isInteger(id) || !name) return badRequest('카테고리 이름을 적어주세요.');
  const store = await own(a, id);
  if (!store) return denied();
  const { error } = await a.svc.from('checklist_categories').update({ name }).eq('id', id);
  if (error) return dup(error);
  try {
    return await reply(a, store);
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function DELETE(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const id = Number(b?.id);
  if (!Number.isInteger(id)) return badRequest('요청이 올바르지 않습니다.');
  const store = await own(a, id);
  if (!store) return denied();
  try {
    if ((await loadCategories(a.svc, store)).length <= 1) return badRequest('카테고리는 하나 이상 있어야 합니다.');
    // FK(on delete set null)가 항목의 카테고리를 비우고, 빈 항목은 첫 카테고리로 보인다
    const { error } = await a.svc.from('checklist_categories').delete().eq('id', id);
    if (error) return dbError(error);
    return await reply(a, store);
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function PUT(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const categoryId = Number(b?.categoryId);
  const section = typeof b?.section === 'string' ? b.section : '';
  if (!isStore(b?.store) || !isShiftType(b?.shiftType) || !section || !Number.isInteger(categoryId)) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return denied();
  if ((await own(a, categoryId)) !== b.store) return badRequest('이 지점의 카테고리가 아닙니다.');
  const { error } = await a.svc
    .from('checklist_items')
    .update({ category_id: categoryId, updated_at: new Date().toISOString() })
    .eq('store', b.store)
    .eq('shift_type', b.shiftType)
    .eq('section', section)
    .is('deleted_at', null);
  if (error) return dbError(error);
  try {
    return await reply(a, b.store);
  } catch (e) {
    return dbError(e as Error);
  }
}

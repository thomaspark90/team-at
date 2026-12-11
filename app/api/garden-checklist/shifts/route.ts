import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { loadShifts, newShiftKey } from '@/lib/checklist/shifts';
import { isShiftType } from '@/lib/checklist/types';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 조 관리(2026-12-11) — 오픈 · 미들 · 마감 같은 조를 지점별로 직접 만든다. 쓰기는 그 지점 관리 담당 또는 운영진.
// GET    ?store=                  — 그 지점의 조(순서대로). 체크리스트 탭이 있으면 누구나(기록 화면이 쓴다)
// POST   { store, name }          — 추가(맨 뒤)
// PATCH  { store, key, name }     — 이름 바꾸기
// PUT    { store, order: key[] }  — 순서
// DELETE { store, key }           — 삭제. 업무가 남아 있으면 못 지우고, 마지막 하나도 못 지운다. 지난 기록은 남는다.
// 모두 그 지점의 { shifts } 를 돌려준다.

const MAX = 8;
const nameOf = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 12) : '');

type Actor = Exclude<Awaited<ReturnType<typeof requireChecklistActor>>, NextResponse>;
const reply = async (a: Actor, store: StoreId) => NextResponse.json({ shifts: await loadShifts(a.svc, store) });
const denied = () => forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const store = new URL(req.url).searchParams.get('store');
  if (!isStore(store)) return badRequest('지점이 올바르지 않습니다.');
  try {
    return await reply(a, store);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const name = nameOf(b?.name);
  if (!isStore(b?.store) || !name) return badRequest('조 이름을 적어주세요.');
  const store = b.store as StoreId;
  if (!canManageStore(a, store)) return denied();
  try {
    const cur = await loadShifts(a.svc, store);
    if (cur.length >= MAX) return badRequest(`조는 ${MAX}개까지 만들 수 있습니다.`);
    if (cur.some((s) => s.name === name)) return badRequest('같은 이름의 조가 이미 있습니다.');
    const { error } = await a.svc.from('checklist_shifts').insert({ store, key: newShiftKey(), name, crew_rule: 'all', sort_order: Math.max(-1, ...cur.map((s) => s.sortOrder)) + 1 });
    if (error) return dbError(error);
    return await reply(a, store);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const name = nameOf(b?.name);
  if (!isStore(b?.store) || !isShiftType(b?.key) || !name) return badRequest('조 이름을 적어주세요.');
  const store = b.store as StoreId;
  if (!canManageStore(a, store)) return denied();
  try {
    const cur = await loadShifts(a.svc, store);
    if (!cur.some((s) => s.key === b.key)) return badRequest('없는 조입니다.');
    if (cur.some((s) => s.key !== b.key && s.name === name)) return badRequest('같은 이름의 조가 이미 있습니다.');
    const { error } = await a.svc.from('checklist_shifts').update({ name }).eq('store', store).eq('key', b.key);
    if (error) return dbError(error);
    return await reply(a, store);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  if (!isStore(b?.store) || !Array.isArray(b?.order) || !b.order.every(isShiftType)) return badRequest('요청이 올바르지 않습니다.');
  const store = b.store as StoreId;
  if (!canManageStore(a, store)) return denied();
  try {
    const cur = await loadShifts(a.svc, store);
    const order = b.order as string[];
    if (order.length !== cur.length || !cur.every((s) => order.includes(s.key))) return NextResponse.json({ error: '다른 사람이 조를 바꿨습니다. 새로고침한 뒤 다시 해 주세요.' }, { status: 409 });
    for (let i = 0; i < order.length; i++) {
      const key = order[i];
      const { error } = await a.svc.from('checklist_shifts').update({ sort_order: i }).eq('store', store).eq('key', key);
      if (error) return dbError(error);
    }
    return await reply(a, store);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  if (!isStore(b?.store) || !isShiftType(b?.key)) return badRequest('요청이 올바르지 않습니다.');
  const store = b.store as StoreId;
  if (!canManageStore(a, store)) return denied();
  try {
    const cur = await loadShifts(a.svc, store);
    if (!cur.some((s) => s.key === b.key)) return await reply(a, store);
    if (cur.length <= 1) return badRequest('조는 하나 이상 있어야 합니다.');
    const { count, error: cntErr } = await a.svc.from('checklist_items').select('id', { count: 'exact', head: true }).eq('store', store).eq('shift_type', b.key).is('deleted_at', null);
    if (cntErr) return dbError(cntErr);
    if (count) return badRequest(`이 조에 업무 ${count}개가 남아 있습니다. 업무를 먼저 지워 주세요.`);
    const { error } = await a.svc.from('checklist_shifts').update({ deleted_at: new Date().toISOString() }).eq('store', store).eq('key', b.key);
    if (error) return dbError(error);
    return await reply(a, store);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

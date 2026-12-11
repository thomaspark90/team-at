import { NextResponse } from 'next/server';
import { canTakeOver } from '@/lib/checklist/assignment';
import { badRequest, canManageStore, dbError, forbid, isDeviceFor, recordedBy, requireChecklistActor, type ChecklistActor } from '@/lib/checklist/access';
import { notifySuggestion } from '@/lib/checklist/suggestion-notify';
import { loadShifts, shiftNameOf } from '@/lib/checklist/shifts';
import type { ChecklistShift, ChecklistSuggestion, SuggestionStatus } from '@/lib/checklist/types';
import { afterResponse } from '@/lib/after-response';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 항목 제안(2026-12-11) — 근무자가 체크리스트 항목에 건의를 남기고, 그 지점 관리 담당·운영진이 항목 관리 화면에서 반영·보류한다.
// POST  { itemId, body, staffId? }  — 그 지점 체크리스트를 쓰는 사람 누구나. 공용 기기는 고른 근무자 이름으로 남긴다. 담당에게 알림.
// GET   ?store=                     — 관리 담당·운영진. 대기 중 먼저, 최근 100건.
// PATCH { id, status }              — 관리 담당·운영진. status = accepted(반영) | dismissed(보류) | open(되돌리기)

const STATUSES: SuggestionStatus[] = ['open', 'accepted', 'dismissed'];
const COLS = 'id, item_id, store, body, by_name, status, handled_by_name, handled_at, created_at, checklist_items(label, shift_type)';

/* eslint-disable @typescript-eslint/no-explicit-any */
const toSuggestion = (r: any, shifts: ChecklistShift[] = []): ChecklistSuggestion => ({
  id: Number(r.id),
  itemId: Number(r.item_id),
  itemLabel: r.checklist_items?.label ?? '',
  shiftType: r.checklist_items?.shift_type ?? 'open',
  shiftName: shiftNameOf(shifts, r.store, r.checklist_items?.shift_type ?? ''),
  body: r.body,
  byName: r.by_name,
  createdAt: r.created_at,
  status: r.status,
  handledByName: r.handled_by_name,
  handledAt: r.handled_at,
});

/** 이 지점 체크리스트를 쓰는 사람인가 — 운영진·관리 담당·공용 기기·지점 직원 */
const usesStore = (a: ChecklistActor, store: StoreId) => a.editor || canManageStore(a, store) || isDeviceFor(a, store) || canTakeOver(a, store);

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const itemId = Number(b?.itemId);
  const body = typeof b?.body === 'string' ? b.body.trim().slice(0, 500) : '';
  if (!Number.isInteger(itemId)) return badRequest('업무가 올바르지 않습니다.');
  if (!body) return badRequest('의견을 적어 주세요.');

  const { data: item, error: itemErr } = await a.svc.from('checklist_items').select('id, store, shift_type, label').eq('id', itemId).maybeSingle();
  if (itemErr) return dbError(itemErr);
  if (!item || !isStore(item.store)) return badRequest('업무를 찾을 수 없습니다.');
  const store = item.store as StoreId;
  if (!usesStore(a, store)) return forbid('이 지점 체크리스트에만 의견을 보낼 수 있습니다.');
  const by = await recordedBy(a, store, b?.staffId);
  if ('error' in by) return badRequest(by.error);

  const { data, error } = await a.svc
    .from('checklist_suggestions')
    .insert({ item_id: itemId, store, body, by_user: a.userId, by_name: by.name, by_staff_id: by.staffId })
    .select(COLS)
    .single();
  if (error) return dbError(error);

  afterResponse('체크리스트 의견 알림', async () =>
    notifySuggestion(a.svc, { store, shiftLabel: shiftNameOf(await loadShifts(a.svc, store, { withDeleted: true }), store, item.shift_type), itemLabel: item.label, body, byName: by.name }),
  );
  return NextResponse.json({ suggestion: toSuggestion(data) });
}

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const store = new URL(req.url).searchParams.get('store');
  if (!isStore(store)) return badRequest('지점이 올바르지 않습니다.');
  if (!canManageStore(a, store)) return forbid('이 지점 업무를 관리하는 사람만 볼 수 있습니다.');
  const { data, error } = await a.svc.from('checklist_suggestions').select(COLS).eq('store', store).order('created_at', { ascending: false }).limit(100);
  if (error) return dbError(error);
  const shifts = await loadShifts(a.svc, store, { withDeleted: true });
  const list = (data ?? []).map((r) => toSuggestion(r, shifts));
  // 대기 중 먼저, 그 안에서는 최신순
  list.sort((x, y) => Number(y.status === 'open') - Number(x.status === 'open'));
  return NextResponse.json({ suggestions: list });
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const id = Number(b?.id);
  const status = b?.status as SuggestionStatus;
  if (!Number.isInteger(id) || !STATUSES.includes(status)) return badRequest('요청이 올바르지 않습니다.');
  const { data: row, error: rowErr } = await a.svc.from('checklist_suggestions').select('store').eq('id', id).maybeSingle();
  if (rowErr) return dbError(rowErr);
  if (!row) return badRequest('의견을 찾을 수 없습니다.');
  if (!canManageStore(a, row.store)) return forbid('이 지점 업무를 관리하는 사람만 처리할 수 있습니다.');

  const handled = status === 'open' ? { handled_by_name: null, handled_at: null } : { handled_by_name: a.name, handled_at: new Date().toISOString() };
  const { data, error } = await a.svc.from('checklist_suggestions').update({ status, ...handled }).eq('id', id).select(COLS).single();
  if (error) return dbError(error);
  return NextResponse.json({ suggestion: toSuggestion(data) });
}

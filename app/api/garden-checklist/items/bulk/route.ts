import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { MAX_DRAFTS, mergeOrder, splitDuplicates, type ItemDraft } from '@/lib/checklist/drafts';
import { freezePast } from '@/lib/checklist/freeze';
import { toColumns } from '@/lib/checklist/item-columns';
import { renumber } from '@/lib/checklist/ordering';
import { loadCategories, loadItems, toItem } from '@/lib/checklist/queries';
import { loadShifts } from '@/lib/checklist/shifts';
import { isShiftType } from '@/lib/checklist/types';
import { isStore } from '@/lib/schedule/access';

export const runtime = 'nodejs';

// 업무 여러 개(2026-12-15) — 그 지점 관리 담당 또는 운영진.
// POST  { store, shiftType, items: ItemDraft[] } — 한 번에 넣기. 같은 업무(카테고리 · 이름 · 반복)가 이미 있으면 건너뛴다. 있던 업무는 건드리지 않는다.
// PATCH { store, ids, patch }                    — 한 번에 바꾸기(시간 · 반복 · 사진 필수 · 보관).
// 모두 그 지점의 { items } 를 돌려준다(POST 는 added · skipped 도).

const PATCHABLE = ['dueTime', 'frequency', 'weekday', 'monthWeek', 'photoRequired', 'active'];

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  if (!b || !isStore(b.store) || !isShiftType(b.shiftType) || !Array.isArray(b.items)) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  if (b.items.length === 0) return badRequest('넣을 업무를 골라 주세요.');
  if (b.items.length > MAX_DRAFTS) return badRequest(`한 번에 ${MAX_DRAFTS}개까지 넣을 수 있습니다.`);

  const rows: { draft: ItemDraft; cols: Record<string, unknown> }[] = [];
  for (const raw of b.items as Record<string, unknown>[]) {
    const { section, label, detail, frequency, weekday, monthWeek, dueTime, photoRequired } = raw ?? {};
    const cols = toColumns({ section, label, detail, frequency, weekday, ...(frequency === 'monthly' ? { monthWeek } : {}), dueTime, photoRequired });
    if (typeof cols === 'string') return badRequest(`${typeof label === 'string' && label ? `「${label.slice(0, 30)}」 ` : ''}${cols}`);
    rows.push({
      cols,
      draft: { ...(raw as unknown as ItemDraft), section: cols.section as string, label: cols.label as string, weekday: cols.weekday as number | null, monthWeek: (cols.month_week as number | undefined) ?? 1 },
    });
  }

  try {
    if (!(await loadShifts(a.svc, b.store)).some((s) => s.key === b.shiftType)) return badRequest('없는 조입니다. 새로고침해 주세요.');
    await freezePast(a.svc, b.store);
    const [items, categories] = await Promise.all([loadItems(a.svc, b.store), loadCategories(a.svc, b.store)]);
    const current = items.filter((i) => i.shiftType === b.shiftType);
    const { fresh, duplicates } = splitDuplicates(current, rows.map((r) => r.draft));
    if (fresh.length === 0) return NextResponse.json({ items, added: 0, skipped: duplicates.length });

    // 파트는 카테고리 단위 — 같은 카테고리가 이미 있으면 그 파트, 없으면 원래 파트와 이름이 같은 파트, 그것도 없으면 비워 첫 파트
    const partOf = (d: ItemDraft) => {
      const peer = current.find((i) => i.section === d.section);
      return peer ? (peer.categoryId ?? null) : (categories.find((c) => c.name === d.part)?.id ?? null);
    };
    const last = Math.max(0, ...current.map((i) => i.sortOrder));
    const { data, error } = await a.svc
      .from('checklist_items')
      .insert(
        fresh.map((d, n) => ({
          month_week: 1,
          ...rows.find((r) => r.draft === d)!.cols,
          store: b.store,
          shift_type: b.shiftType,
          origin: 'app',
          category_id: partOf(d),
          sort_order: last + (n + 1) * 10,
        })),
      )
      .select('*');
    if (error) return dbError(error);

    // 있던 카테고리에 넣은 업무는 그 카테고리 끝으로 모은다
    const added = (data ?? []).map(toItem).sort((x, y) => x.sortOrder - y.sortOrder);
    const before = new Map([...current, ...added].map((i) => [i.id, i.sortOrder]));
    const moved = renumber(mergeOrder(current, added)).filter((i) => before.get(i.id) !== i.sortOrder);
    const results = await Promise.all(moved.map((i) => a.svc.from('checklist_items').update({ sort_order: i.sortOrder }).eq('id', i.id)));
    const failed = results.find((r) => r.error);
    if (failed?.error) return dbError(failed.error);
    return NextResponse.json({ items: await loadItems(a.svc, b.store), added: added.length, skipped: duplicates.length });
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function PATCH(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const ids: number[] = Array.isArray(b?.ids) ? Array.from(new Set(b.ids.map(Number))) : [];
  if (!isStore(b?.store) || ids.length === 0 || ids.length > 200 || !ids.every(Number.isInteger) || !b?.patch || typeof b.patch !== 'object') return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  const cols = toColumns(Object.fromEntries(Object.entries(b.patch).filter(([k]) => PATCHABLE.includes(k))));
  if (typeof cols === 'string') return badRequest(cols);
  if (Object.keys(cols).length === 0) return badRequest('바꿀 내용을 골라 주세요.');
  try {
    await freezePast(a.svc, b.store);
    // store 로 한 번 더 거른다 — 다른 지점 업무의 id 를 보내도 바뀌지 않는다
    const { error } = await a.svc.from('checklist_items').update({ ...cols, updated_at: new Date().toISOString() }).eq('store', b.store).in('id', ids).is('deleted_at', null);
    if (error) return dbError(error);
    return NextResponse.json({ items: await loadItems(a.svc, b.store) });
  } catch (e) {
    return dbError(e as Error);
  }
}

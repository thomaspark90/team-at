import { NextResponse } from 'next/server';
import { badRequest, dbError, isId, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { SnapshotProblem, computeCost, insertSnapshot } from '@/lib/menu-cost/queries';
import { fail, ok } from '@/lib/menu-cost/respond';
import type { Line } from '@/lib/menu-cost/types';

export const runtime = 'nodejs';

// 메뉴 추가(복제 포함) · 수정 · 상태 변경 · 삭제.
//   · 확정: 변형마다 가장 최근 저장본에 「확정」 표시를 붙인다. 다시 계산하지 않는다 — 확정하는 값은 저장해 둔 그 값이다.
//   · 삭제: 보관한 메뉴만. 지우지 않고 숨긴다.

const CATEGORIES = ['drink', 'dessert', 'brunch'];
const STATUSES = ['draft', 'confirmed', 'archived'];

function toColumns(b: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if ('name' in b) {
    const v = typeof b.name === 'string' ? b.name.trim() : '';
    if (!v) return '메뉴 이름을 적어 주세요.';
    out.name = v.slice(0, 80);
  }
  if ('category' in b) {
    if (!CATEGORIES.includes(String(b.category))) return '분류가 올바르지 않습니다.';
    out.category = b.category;
  }
  if ('yieldCount' in b) {
    const v = Number(b.yieldCount);
    if (!(v > 0)) return '완성 수량은 0 보다 큰 숫자로 적어 주세요.';
    out.yield_count = v;
  }
  if ('note' in b) out.note = typeof b.note === 'string' ? b.note.trim().slice(0, 500) : '';
  return out;
}

export async function POST(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return badRequest('요청이 올바르지 않습니다.');
  try {
    // 복제 — 시안을 나란히 비교하려고 메뉴를 통째로 베낀다. 새 메뉴는 「검토 중」으로 시작한다.
    if (isId(b.cloneFrom)) {
      const { data: src, error } = await a.svc.from('menu_cost_menus').select('*').eq('id', b.cloneFrom).is('deleted_at', null).maybeSingle();
      if (error) return dbError(error);
      if (!src) return badRequest('메뉴를 찾지 못했습니다.');
      const { data: made, error: e1 } = await a.svc
        .from('menu_cost_menus')
        .insert({ name: `${src.name} 사본`.slice(0, 80), category: src.category, yield_count: src.yield_count, note: src.note, updated_by_name: a.name })
        .select('id')
        .single();
      if (e1) return dbError(e1);
      const menuId = Number(made.id);
      const { data: vars, error: e2 } = await a.svc.from('menu_cost_variants').select('*').eq('menu_id', b.cloneFrom).is('deleted_at', null).order('sort').order('id');
      if (e2) return dbError(e2);
      for (const v of vars ?? []) {
        const { data: nv, error: e3 } = await a.svc
          .from('menu_cost_variants')
          .insert({ menu_id: menuId, name: v.name, sale_price: v.sale_price, pack_set_id: v.pack_set_id, lines: v.lines, sort: v.sort, updated_by_name: a.name })
          .select('id')
          .single();
        if (e3) return dbError(e3);
        // 사본도 저장본을 하나 갖고 시작한다. 지금 단가로 계산하므로 원본의 「그때 값」과 다를 수 있다.
        try {
          const cost = await computeCost(a.svc, { menuId, lines: (v.lines ?? []) as Line[], packSetId: v.pack_set_id ? Number(v.pack_set_id) : null });
          await insertSnapshot(a.svc, Number(nv.id), v.sale_price ?? null, cost, a.name);
        } catch (e) {
          if (!(e instanceof SnapshotProblem)) throw e; // 레시피 문제는 사본을 열어 고치면 된다
        }
      }
      return ok({ id: menuId });
    }

    const cols = toColumns({ ...b, name: b.name ?? '' });
    if (typeof cols === 'string') return badRequest(cols);
    const { data, error } = await a.svc.from('menu_cost_menus').insert({ ...cols, updated_by_name: a.name }).select('id').single();
    if (error) return dbError(error);
    const menuId = Number(data.id);
    const names = (Array.isArray(b.variants) ? b.variants : ['']).map((n) => String(n).trim().slice(0, 30)).slice(0, 6);
    const rows = (names.length ? names : ['']).map((name, i) => ({ menu_id: menuId, name, sort: i, updated_by_name: a.name }));
    const { error: e2 } = await a.svc.from('menu_cost_variants').insert(rows);
    if (e2) return dbError(e2);
    return ok({ id: menuId });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !isId(b.id)) return badRequest('요청이 올바르지 않습니다.');
  const cols = toColumns(b);
  if (typeof cols === 'string') return badRequest(cols);
  const { data: cur, error: curErr } = await a.svc.from('menu_cost_menus').select('status').eq('id', b.id).maybeSingle();
  if (curErr) return dbError(curErr);
  if (!cur) return badRequest('메뉴를 찾지 못했습니다.');

  if ('status' in b) {
    if (!STATUSES.includes(String(b.status))) return badRequest('상태가 올바르지 않습니다.');
    cols.status = b.status;
    if (b.status === 'confirmed' && cur.status !== 'confirmed') {
      const { data: vars, error } = await a.svc.from('menu_cost_variants').select('id, name').eq('menu_id', b.id).is('deleted_at', null);
      if (error) return dbError(error);
      const latestIds: number[] = [];
      for (const v of vars ?? []) {
        const { data: snap, error: e } = await a.svc
          .from('menu_cost_snapshots')
          .select('id')
          .eq('variant_id', v.id)
          .order('saved_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(1);
        if (e) return dbError(e);
        if (!snap?.length) return badRequest(`'${v.name || '기본'}' 변형을 아직 저장한 적이 없습니다. 레시피를 저장한 뒤 확정해 주세요.`);
        latestIds.push(Number(snap[0].id));
      }
      if (!latestIds.length) return badRequest('변형이 없는 메뉴는 확정할 수 없습니다.');
      const { error: e2 } = await a.svc.from('menu_cost_snapshots').update({ confirmed: true }).in('id', latestIds);
      if (e2) return dbError(e2);
    }
  }
  if (b.deleted === true) {
    const status = (cols.status as string | undefined) ?? cur.status;
    if (status !== 'archived') return badRequest('보관한 메뉴만 지울 수 있습니다.');
    cols.deleted_at = new Date().toISOString();
  }
  if (b.deleted === false) cols.deleted_at = null;
  if (!Object.keys(cols).length) return badRequest('바꿀 내용이 없습니다.');
  const { error } = await a.svc
    .from('menu_cost_menus')
    .update({ ...cols, updated_at: new Date().toISOString(), updated_by_name: a.name })
    .eq('id', b.id);
  if (error) return dbError(error);
  return ok();
}

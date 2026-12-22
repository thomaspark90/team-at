import { NextResponse } from 'next/server';
import { badRequest, dbError, isId, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { cleanLines } from '@/lib/menu-cost/calc';
import { computeCost, insertSnapshot, loadVariantRow } from '@/lib/menu-cost/queries';
import { fail, ok } from '@/lib/menu-cost/respond';
import type { Line } from '@/lib/menu-cost/types';

export const runtime = 'nodejs';

// 변형(ICE · HOT 등) 추가 · 저장 · 삭제.
//   · 레시피 · 판매가 · 포장 세트를 저장하면 그때의 재료 단가로 계산한 저장본이 하나 생긴다. 화면의 대표 숫자는 가장 최근 저장본이다.
//   · recalc: true — 레시피는 그대로 두고 지금 단가로 다시 계산해 새 저장본을 만든다. 이전 저장본은 이력으로 남는다.
//   · 계산할 수 없는 레시피(환산값 없음 · 지워진 재료)는 저장하지 않고 이유를 돌려준다.

export async function POST(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !isId(b.menuId)) return badRequest('요청이 올바르지 않습니다.');
  try {
    const name = typeof b.name === 'string' ? b.name.trim().slice(0, 30) : '';
    // copyFrom — 「HOT 을 ICE 에서 복사」처럼 같은 메뉴의 다른 변형 레시피를 베껴 시작한다.
    const src = isId(b.copyFrom) ? await loadVariantRow(a.svc, b.copyFrom) : null;
    const { data: last } = await a.svc.from('menu_cost_variants').select('sort').eq('menu_id', b.menuId).order('sort', { ascending: false }).limit(1);
    const { data, error } = await a.svc
      .from('menu_cost_variants')
      .insert({
        menu_id: b.menuId,
        name,
        sort: Number(last?.[0]?.sort ?? -1) + 1,
        lines: src?.lines ?? [],
        pack_set_id: src?.packSetId ?? null,
        sale_price: src?.salePrice ?? null,
        updated_by_name: a.name,
      })
      .select('id')
      .single();
    if (error) return dbError(error);
    return ok({ id: Number(data.id) });
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !isId(b.id)) return badRequest('요청이 올바르지 않습니다.');
  try {
    const cur = await loadVariantRow(a.svc, b.id);
    if (!cur) return badRequest('변형을 찾지 못했습니다.');

    const cols: Record<string, unknown> = {};
    if ('name' in b) cols.name = typeof b.name === 'string' ? b.name.trim().slice(0, 30) : '';
    let lines: Line[] = cur.lines;
    let salePrice = cur.salePrice;
    let packSetId = cur.packSetId;
    let costChanging = b.recalc === true;
    if ('lines' in b) {
      const v = cleanLines(b.lines);
      if (typeof v === 'string') return badRequest(v);
      cols.lines = lines = v;
      costChanging = true;
    }
    if ('salePrice' in b) {
      if (b.salePrice === null || b.salePrice === '') salePrice = null;
      else {
        const v = Number(b.salePrice);
        if (!Number.isInteger(v) || v < 0) return badRequest('판매가는 0 이상의 원 단위 숫자로 적어 주세요.');
        salePrice = v;
      }
      cols.sale_price = salePrice;
      costChanging = true;
    }
    if ('packSetId' in b) {
      cols.pack_set_id = packSetId = isId(b.packSetId) ? b.packSetId : null;
      costChanging = true;
    }
    if (b.deleted === true) {
      const { data: rest, error } = await a.svc.from('menu_cost_variants').select('id').eq('menu_id', cur.menuId).is('deleted_at', null);
      if (error) return dbError(error);
      if ((rest ?? []).length <= 1) return badRequest('마지막 변형은 지울 수 없습니다.');
      cols.deleted_at = new Date().toISOString();
      costChanging = false;
    }
    if (!Object.keys(cols).length && !costChanging) return badRequest('바꿀 내용이 없습니다.');

    // 먼저 계산해 본다 — 계산 못 하는 레시피면 아무것도 바꾸지 않고 돌려보낸다.
    const cost = costChanging ? await computeCost(a.svc, { menuId: cur.menuId, lines, packSetId }) : null;
    if (Object.keys(cols).length) {
      const { error } = await a.svc
        .from('menu_cost_variants')
        .update({ ...cols, updated_at: new Date().toISOString(), updated_by_name: a.name })
        .eq('id', b.id);
      if (error) return dbError(error);
    }
    if (cost) await insertSnapshot(a.svc, b.id, salePrice, cost, a.name);
    // 목록의 「최근 수정」 순서가 따라오도록 메뉴에도 시각을 남긴다.
    await a.svc.from('menu_cost_menus').update({ updated_at: new Date().toISOString(), updated_by_name: a.name }).eq('id', cur.menuId);
    return ok();
  } catch (e) {
    return fail(e);
  }
}

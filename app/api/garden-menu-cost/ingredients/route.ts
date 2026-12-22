import { NextResponse } from 'next/server';
import { badRequest, dbError, isId, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { cleanLines } from '@/lib/menu-cost/calc';
import { toPriceHistory, usagesOf } from '@/lib/menu-cost/queries';
import { fail, ok } from '@/lib/menu-cost/respond';

export const runtime = 'nodejs';

// 재료 추가 · 수정 · 삭제 · 단가 이력.
//   · 단가에 영향을 주는 값(구매가 · VAT · 용량 · 단위 · 환산값 · 수율)을 고치면 고치기 전 값을 이력에 남긴다.
//   · 만드는 재료의 레시피에는 사는 재료만 넣을 수 있다(깊이 1단).
//   · 다른 곳에서 쓰는 재료는 지우지 못한다.

type Body = Record<string, unknown>;
const PRICE_COLS = ['price', 'vat_included', 'pack_qty', 'pack_unit', 'g_per_ml', 'yield_rate', 'price_date'] as const;

/** 입력값 → DB 컬럼. 준 필드만 바꾼다. 오류면 문구(string). */
function toColumns(b: Body): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if ('name' in b) {
    const v = typeof b.name === 'string' ? b.name.trim() : '';
    if (!v) return '재료 이름을 적어 주세요.';
    out.name = v.slice(0, 80);
  }
  if ('price' in b) {
    const v = Number(b.price);
    if (!Number.isFinite(v) || v < 0) return '구매가는 0 이상의 숫자로 적어 주세요.';
    out.price = v;
  }
  if ('vatIncluded' in b) out.vat_included = b.vatIncluded !== false;
  if ('packQty' in b) {
    const v = Number(b.packQty);
    if (!(v > 0)) return '용량은 0 보다 큰 숫자로 적어 주세요.';
    out.pack_qty = v;
  }
  if ('packUnit' in b) {
    if (b.packUnit !== 'g' && b.packUnit !== 'ml' && b.packUnit !== 'ea') return '단위가 올바르지 않습니다.';
    out.pack_unit = b.packUnit;
  }
  if ('gPerMl' in b) {
    if (b.gPerMl === null || b.gPerMl === '') out.g_per_ml = null;
    else {
      const v = Number(b.gPerMl);
      if (!(v > 0)) return '환산값(1ml = 몇 g)은 0 보다 큰 숫자로 적어 주세요.';
      out.g_per_ml = v;
    }
  }
  if ('yieldRate' in b) {
    const v = Number(b.yieldRate);
    if (!(v > 0 && v <= 1)) return '수율은 1~100% 사이로 적어 주세요.';
    out.yield_rate = v;
  }
  if ('priceDate' in b) {
    const v = typeof b.priceDate === 'string' ? b.priceDate : '';
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return '기준일이 올바르지 않습니다.';
    out.price_date = v || null;
  }
  if ('lines' in b) {
    const v = cleanLines(b.lines);
    if (typeof v === 'string') return v;
    out.lines = v;
  }
  if ('reorderItemId' in b) out.reorder_item_id = isId(b.reorderItemId) ? b.reorderItemId : null;
  if ('note' in b) out.note = typeof b.note === 'string' ? b.note.trim().slice(0, 300) : '';
  return out;
}

/** 만드는 재료의 레시피 검사 — 사는 재료만, 자기 자신 금지. */
async function checkMakeLines(svc: import('@supabase/supabase-js').SupabaseClient, lines: { ingredientId: number }[], selfId?: number): Promise<string | null> {
  if (!lines.length) return null;
  const ids = Array.from(new Set(lines.map((l) => l.ingredientId)));
  if (selfId && ids.includes(selfId)) return '만드는 재료에 자기 자신을 넣을 수 없습니다.';
  const { data, error } = await svc.from('menu_cost_ingredients').select('id, kind, name').in('id', ids).is('deleted_at', null);
  if (error) return error.message;
  if ((data ?? []).length !== ids.length) return '지워진 재료가 들어 있습니다.';
  const nested = (data ?? []).find((r) => r.kind !== 'buy');
  return nested ? `만드는 재료 안에는 사는 재료만 넣을 수 있습니다('${nested.name}'은 만드는 재료).` : null;
}

export async function GET(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!isId(id)) return badRequest('요청이 올바르지 않습니다.');
  const { data, error } = await a.svc
    .from('menu_cost_ingredient_prices')
    .select('*')
    .eq('ingredient_id', id)
    .order('replaced_at', { ascending: false })
    .limit(30);
  if (error) return dbError(error);
  return NextResponse.json({ history: (data ?? []).map(toPriceHistory) });
}

export async function POST(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return badRequest('요청이 올바르지 않습니다.');
  const kind = b.kind === 'make' ? 'make' : 'buy';
  const cols = toColumns({ ...b, name: b.name ?? '' });
  if (typeof cols === 'string') return badRequest(cols);
  if (cols.pack_qty === undefined || cols.pack_unit === undefined) return badRequest(kind === 'make' ? '완성량을 적어 주세요.' : '구매 용량을 적어 주세요.');
  if (kind === 'make') {
    cols.price = 0;
    cols.vat_included = true;
    const bad = await checkMakeLines(a.svc, (cols.lines as { ingredientId: number }[] | undefined) ?? []);
    if (bad) return badRequest(bad);
  } else {
    if (cols.price === undefined) return badRequest('구매가를 적어 주세요. 물 · 얼음처럼 값이 없는 재료는 0 을 적습니다.');
    cols.lines = [];
  }
  const { data, error } = await a.svc.from('menu_cost_ingredients').insert({ ...cols, kind, updated_by_name: a.name }).select('id').single();
  if (error) return dbError(error);
  return ok({ id: Number(data.id) });
}

export async function PATCH(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !isId(b.id)) return badRequest('요청이 올바르지 않습니다.');
  try {
    const { data: cur, error: curErr } = await a.svc.from('menu_cost_ingredients').select('*').eq('id', b.id).maybeSingle();
    if (curErr) return dbError(curErr);
    if (!cur) return badRequest('재료를 찾지 못했습니다.');

    if (b.deleted === true) {
      const uses = await usagesOf(a.svc, b.id);
      if (uses.length) return badRequest(`쓰는 곳이 있어 지울 수 없습니다: ${uses.slice(0, 5).join(', ')}${uses.length > 5 ? ` 외 ${uses.length - 5}곳` : ''}`);
    }

    const cols = toColumns(b);
    if (typeof cols === 'string') return badRequest(cols);
    if (cur.kind === 'make') {
      delete cols.price;
      delete cols.vat_included;
      if (cols.lines) {
        const bad = await checkMakeLines(a.svc, cols.lines as { ingredientId: number }[], b.id);
        if (bad) return badRequest(bad);
      }
    } else {
      delete cols.lines;
    }
    if (b.deleted === true) cols.deleted_at = new Date().toISOString();
    if (b.deleted === false) cols.deleted_at = null;
    if (!Object.keys(cols).length) return badRequest('바꿀 내용이 없습니다.');

    // 단가에 영향을 주는 값이 실제로 달라졌을 때만 이력을 남긴다(이름 · 메모만 고치면 남기지 않는다).
    const changed = PRICE_COLS.some((c) => c in cols && String(cols[c] ?? '') !== String(cur[c] ?? ''));
    if (changed) {
      const { error } = await a.svc.from('menu_cost_ingredient_prices').insert({
        ingredient_id: b.id,
        price: cur.price,
        vat_included: cur.vat_included,
        pack_qty: cur.pack_qty,
        pack_unit: cur.pack_unit,
        g_per_ml: cur.g_per_ml,
        yield_rate: cur.yield_rate,
        price_date: cur.price_date,
        replaced_by_name: a.name,
      });
      if (error) return dbError(error);
    }
    const { error } = await a.svc
      .from('menu_cost_ingredients')
      .update({ ...cols, updated_at: new Date().toISOString(), updated_by_name: a.name })
      .eq('id', b.id);
    if (error) return dbError(error);
    return ok();
  } catch (e) {
    return fail(e);
  }
}

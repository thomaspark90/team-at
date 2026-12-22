import { NextResponse } from 'next/server';
import { badRequest, dbError, isId, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { cleanLines } from '@/lib/menu-cost/calc';
import { ok } from '@/lib/menu-cost/respond';

export const runtime = 'nodejs';

// 포장 세트 추가 · 수정 · 삭제. 변형이 쓰고 있는 세트는 지우지 못한다.

function toColumns(b: Record<string, unknown>): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  if ('name' in b) {
    const v = typeof b.name === 'string' ? b.name.trim() : '';
    if (!v) return '포장 세트 이름을 적어 주세요.';
    out.name = v.slice(0, 60);
  }
  if ('lines' in b) {
    const v = cleanLines(b.lines);
    if (typeof v === 'string') return v;
    out.lines = v;
  }
  return out;
}

export async function POST(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return badRequest('요청이 올바르지 않습니다.');
  const cols = toColumns({ ...b, name: b.name ?? '' });
  if (typeof cols === 'string') return badRequest(cols);
  const { data, error } = await a.svc.from('menu_cost_pack_sets').insert({ ...cols, updated_by_name: a.name }).select('id').single();
  if (error) return dbError(error);
  return ok({ id: Number(data.id) });
}

export async function PATCH(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !isId(b.id)) return badRequest('요청이 올바르지 않습니다.');
  const cols = toColumns(b);
  if (typeof cols === 'string') return badRequest(cols);
  if (b.deleted === true) {
    const { data, error } = await a.svc.from('menu_cost_variants').select('id').eq('pack_set_id', b.id).is('deleted_at', null).limit(1);
    if (error) return dbError(error);
    if (data?.length) return badRequest('이 포장 세트를 쓰는 메뉴가 있어 지울 수 없습니다.');
    cols.deleted_at = new Date().toISOString();
  }
  if (b.deleted === false) cols.deleted_at = null;
  if (!Object.keys(cols).length) return badRequest('바꿀 내용이 없습니다.');
  const { error } = await a.svc
    .from('menu_cost_pack_sets')
    .update({ ...cols, updated_at: new Date().toISOString(), updated_by_name: a.name })
    .eq('id', b.id);
  if (error) return dbError(error);
  return ok();
}

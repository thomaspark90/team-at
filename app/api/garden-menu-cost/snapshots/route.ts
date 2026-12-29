import { NextResponse } from 'next/server';
import { badRequest, dbError, isId, requireMenuCostActor } from '@/lib/menu-cost/access';
import { toSnapshot } from '@/lib/menu-cost/queries';

export const runtime = 'nodejs';

// 변형의 저장본 이력 — 최근 것부터.
export async function GET(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const id = Number(new URL(req.url).searchParams.get('variantId'));
  if (!isId(id)) return badRequest('요청이 올바르지 않습니다.');
  const { data, error } = await a.svc
    .from('menu_cost_snapshots')
    .select('*')
    .eq('variant_id', id)
    .order('saved_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(50);
  if (error) return dbError(error);
  return NextResponse.json({ snapshots: (data ?? []).map(toSnapshot) });
}

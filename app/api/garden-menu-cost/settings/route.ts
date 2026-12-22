import { NextResponse } from 'next/server';
import { badRequest, dbError, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { ok } from '@/lib/menu-cost/respond';

export const runtime = 'nodejs';

// 목표 원가율 범위(0.25 = 25%). 둘 다 비우면 원가율만 보여주고 권장 판매가 · 범위 표시는 하지 않는다.
export async function PATCH(req: Request) {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return badRequest('요청이 올바르지 않습니다.');
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  let min: number | null = null;
  let max: number | null = null;
  if (!empty(b.targetMin) || !empty(b.targetMax)) {
    min = Number(b.targetMin);
    max = Number(b.targetMax);
    if (!(min > 0 && max < 1 && min < max)) return badRequest('목표 원가율은 아래 끝이 위 끝보다 작게, 1~99% 사이로 적어 주세요.');
  }
  const { error } = await a.svc
    .from('menu_cost_settings')
    .upsert({ id: 1, target_min: min, target_max: max, updated_at: new Date().toISOString(), updated_by_name: a.name });
  if (error) return dbError(error);
  return ok();
}

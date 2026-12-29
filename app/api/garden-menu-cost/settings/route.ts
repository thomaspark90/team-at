import { NextResponse } from 'next/server';
import { badRequest, dbError, readBody, requireMenuCostActor } from '@/lib/menu-cost/access';
import { ok } from '@/lib/menu-cost/respond';

export const runtime = 'nodejs';

// 목표 원가율 범위(0.25 = 25%). 둘 다 비우면 원가율만 보여주고 권장 판매가 · 범위 표시는 하지 않는다.
// 포장 할인(원) — 모든 메뉴 공통. 포장 판매가 = 매장 판매가 − 포장 할인. 준 때만 바꾼다.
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
  const extra: Record<string, unknown> = {};
  if ('takeoutDiscount' in b) {
    const d = empty(b.takeoutDiscount) ? 0 : Number(b.takeoutDiscount);
    if (!Number.isInteger(d) || d < 0) return badRequest('포장 할인은 0 이상의 원 단위 숫자로 적어 주세요.');
    extra.takeout_discount = d;
  }
  const { error } = await a.svc
    .from('menu_cost_settings')
    .upsert({ id: 1, target_min: min, target_max: max, ...extra, updated_at: new Date().toISOString(), updated_by_name: a.name });
  if (error) return dbError(error);
  return ok();
}

import { NextResponse } from 'next/server';
import { dbError, requireMenuCostActor } from '@/lib/menu-cost/access';

export const runtime = 'nodejs';

// 발주 품목표에서 가져올 수 있는 품목 — 이름과 규격만 준다(가격은 결제 기록에 수량이 없어 믿을 수 없으므로 사람이 넣는다).
export async function GET() {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  const { data, error } = await a.svc
    .from('reorder_items')
    .select('id, name, spec_qty, spec_unit, pack_count')
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) return dbError(error);
  return NextResponse.json({
    items: (data ?? []).map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      // 구매 용량 합계 = 낱개 양 × 묶음 수. 규격 미확인이면 null.
      packQty: r.spec_qty != null ? Number(r.spec_qty) * Number(r.pack_count ?? 1) : null,
      packUnit: (r.spec_unit as 'g' | 'ml' | 'ea' | null) ?? null,
    })),
  });
}

import { NextResponse } from 'next/server';
import { requireMenuCostActor } from '@/lib/menu-cost/access';
import { loadBoard } from '@/lib/menu-cost/queries';
import { fail } from '@/lib/menu-cost/respond';

export const runtime = 'nodejs';

// 메뉴 원가 — 재료표 · 포장 세트 · 메뉴(변형 · 가장 최근 저장본) · 설정을 한 번에.
export async function GET() {
  const a = await requireMenuCostActor();
  if (a instanceof NextResponse) return a;
  try {
    return NextResponse.json(await loadBoard(a.svc));
  } catch (e) {
    return fail(e);
  }
}

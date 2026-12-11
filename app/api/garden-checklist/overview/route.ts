import { NextResponse } from 'next/server';
import { badRequest, requireChecklistActor } from '@/lib/checklist/access';
import { loadOverview } from '@/lib/checklist/overview';
import { isShiftType } from '@/lib/checklist/types';
import { isStore } from '@/lib/schedule/access';
import { isYmd, kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// GET ?store=&shiftType=&from=YYYY-MM-DD&to=YYYY-MM-DD — 날짜별 완수 현황(최대 42일).
// 읽기 전용 — 체크리스트 탭이 있으면 누구나 전 지점을 본다(2026-12-11 대표 결정). 체크 권한과는 무관하다.
export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const q = new URL(req.url).searchParams;
  const store = q.get('store');
  const shiftType = q.get('shiftType');
  const from = q.get('from');
  const to = q.get('to');
  if (!isStore(store) || !isShiftType(shiftType) || !isYmd(from) || !isYmd(to) || from > to) return badRequest('요청이 올바르지 않습니다.');
  try {
    return NextResponse.json({ today: kstToday(), days: await loadOverview(a.svc, store, shiftType, from, to) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

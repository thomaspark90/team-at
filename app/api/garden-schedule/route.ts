import { NextResponse } from 'next/server';
import { badRequest, isStore, requireScheduleActor } from '@/lib/schedule/access';
import { loadWeek } from '@/lib/schedule/queries';
import { sheetStatus } from '@/lib/schedule/sheet-sync/status';
import { weekStartOf } from '@/lib/schedule/time';
import { isYmd, kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// GET ?store=yangjae&week=YYYY-MM-DD — 주간 스케줄. 공개 범위는 loadWeek 가 판정한다.
export async function GET(req: Request) {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  const url = new URL(req.url);
  const store = url.searchParams.get('store');
  if (!isStore(store)) return badRequest('지점을 선택하세요.');
  const week = url.searchParams.get('week');
  const weekStart = weekStartOf(isYmd(week) ? week : kstToday());
  try {
    // 시트 반영 상태는 운영진 화면의 상태 줄에만 쓴다(시트 주소가 직원에게 나가지 않게)
    const [week, sheet] = await Promise.all([loadWeek(a.svc, store, weekStart, a.editor), a.editor ? sheetStatus(a.svc, store) : null]);
    return NextResponse.json({ ...week, sheet });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { requireChecklistActor } from '@/lib/checklist/access';
import { loadDay } from '@/lib/checklist/queries';
import { isYmd, kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// GET ?date=YYYY-MM-DD — 하루치 체크리스트. 직원은 자기 지점(배정)분만. 지난 날은 보기 전용.
export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const asked = new URL(req.url).searchParams.get('date');
  // 지난 날은 누구나 볼 수 있다(2026-12-11) — 체크는 openRun 이 당일만 받는다. 앞날은 열지 않는다.
  const today = kstToday();
  const date = isYmd(asked) && asked <= today ? asked : today;
  try {
    return NextResponse.json(await loadDay(a.svc, date, a));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

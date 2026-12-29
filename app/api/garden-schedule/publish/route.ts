import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleEditor } from '@/lib/schedule/access';
import { setWeekPublished } from '@/lib/schedule/publish';
import { weekStartOf } from '@/lib/schedule/time';
import { isYmd } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// POST { store, weekStart, publish } — 배포하면 직원 화면·링크에 그 주 계획이 보인다.
// 스냅샷 규칙은 lib/schedule/publish.
export async function POST(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isStore(b?.store)) return badRequest('지점을 선택하세요.');
  if (!isYmd(b?.weekStart)) return badRequest('주가 올바르지 않습니다.');
  const error = await setWeekPublished(a.svc, b.store, weekStartOf(b.weekStart), b?.publish !== false, a.email);
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}

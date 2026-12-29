import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleEditor } from '@/lib/schedule/access';
import { isYmd, kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// POST { store, date } — 운영진이 그날 근무 정리를 끝냈다는 표시. 다시 눌러도 처음 기록이 남는다. 끝낸 뒤에도 기록은 고칠 수 있다.
export async function POST(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isStore(b?.store)) return badRequest('지점을 선택하세요.');
  if (!isYmd(b?.date) || b.date > kstToday()) return badRequest('날짜가 올바르지 않습니다.');
  const { error } = await a.svc.from('schedule_day_closes').upsert({ store: b.store, work_date: b.date, closed_by: a.email }, { onConflict: 'store,work_date', ignoreDuplicates: true });
  if (error) return dbError(error);
  return NextResponse.json({ ok: true });
}

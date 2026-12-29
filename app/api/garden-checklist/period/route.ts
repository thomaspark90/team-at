import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { badRequest, dbError, requireChecklistActor } from '@/lib/checklist/access';
import { hasPeriod } from '@/lib/checklist/period';
import { clearDone, findTask, loadPeriod, periodRecorder, saveDone } from '@/lib/checklist/period-store';
import { isStore } from '@/lib/schedule/access';

export const runtime = 'nodejs';

// 주간 · 월간 업무(2026-12-16) — GET ?store= : 이번 주 · 이번 달 일정. POST { store, itemId, due, action: 'done' | 'clear', staffId? } : 체크 · 취소.
// due = 하기로 한 날. 사진 필수 업무의 완료는 여기로 못 온다 — ./photo 로 촬영본을 보내야 한다. 업무 추가 · 수정은 ../items.
export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const store = new URL(req.url).searchParams.get('store');
  if (!isStore(store) || !hasPeriod(store)) return badRequest('주간 · 월간 업무를 쓰지 않는 지점입니다.');
  try {
    return NextResponse.json(await loadPeriod(a, store));
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const itemId = Number(b?.itemId);
  if (!b || !isStore(b.store) || !hasPeriod(b.store) || !Number.isInteger(itemId) || typeof b.due !== 'string' || (b.action !== 'done' && b.action !== 'clear')) return badRequest('요청이 올바르지 않습니다.');
  try {
    const by = await periodRecorder(a, b.store, b.staffId);
    if ('error' in by) return NextResponse.json({ error: by.error }, { status: by.status });
    const found = await findTask(a, b.store, itemId, b.due);
    if (!found) return badRequest('바뀐 업무입니다. 새로고침해 주세요.');
    const { task } = found;
    if (b.action === 'done') {
      if (!task.check && task.photoRequired) return badRequest('사진을 찍어야 완료됩니다.');
      return NextResponse.json({ check: (await saveDone(a, found, by)).check });
    }
    if (!task.check) return NextResponse.json({ check: null });
    if (!task.check.clearable) return NextResponse.json({ error: '제출했거나 지난 날에 한 체크는 되돌릴 수 없습니다.' }, { status: 403 });
    const photo = await clearDone(a.svc, task.check);
    if (photo) await del(photo).catch((e) => console.error('[checklist] 사진 삭제 실패:', e));
    return NextResponse.json({ check: null });
  } catch (e) {
    return dbError(e as Error);
  }
}

import { NextResponse } from 'next/server';
import { del } from '@vercel/blob';
import { badRequest, dbError, requireChecklistActor } from '@/lib/checklist/access';
import { canClear, hasPeriod, periodRange } from '@/lib/checklist/period';
import { findTask, loadPeriod, periodRecorder, saveDone, toPeriodCheck } from '@/lib/checklist/period-store';
import { isStore } from '@/lib/schedule/access';
import { kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// 주간 · 월간 업무(2026-12-16) — GET ?store= : 이번 주 · 이번 달 목록. POST { taskId, action: 'done' | 'clear', staffId? } : 체크 · 취소.
// 사진 필수 업무의 완료는 여기로 못 온다 — ./photo 로 촬영본을 보내야 한다.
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
  const taskId = Number(b?.taskId);
  if (!b || !Number.isInteger(taskId) || (b.action !== 'done' && b.action !== 'clear')) return badRequest('요청이 올바르지 않습니다.');
  try {
    const task = await findTask(a.svc, taskId);
    if (!task) return badRequest('없어진 업무입니다. 새로고침해 주세요.');
    const by = await periodRecorder(a, task.store, b.staffId);
    if ('error' in by) return NextResponse.json({ error: by.error }, { status: by.status });

    if (b.action === 'done') {
      if (task.photo_required) return badRequest('사진을 찍어야 완료됩니다.');
      return NextResponse.json({ check: (await saveDone(a, task, by)).check });
    }

    const today = kstToday();
    const { data: prev, error } = await a.svc.from('checklist_period_checks').select('*').eq('task_id', taskId).eq('period_start', periodRange(task.period, today).start).maybeSingle();
    if (error) return dbError(error);
    if (!prev) return NextResponse.json({ check: null });
    if (!canClear(toPeriodCheck(prev), today, a.editor)) return NextResponse.json({ error: '지난 날 체크는 운영진만 되돌릴 수 있습니다.' }, { status: 403 });
    const { error: delErr } = await a.svc.from('checklist_period_checks').delete().eq('id', prev.id);
    if (delErr) return dbError(delErr);
    if (prev.photo_path) await del(prev.photo_path).catch((e) => console.error('[checklist] 사진 삭제 실패:', e));
    return NextResponse.json({ check: null });
  } catch (e) {
    return dbError(e as Error);
  }
}

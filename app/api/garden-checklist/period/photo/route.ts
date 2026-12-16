import { NextResponse } from 'next/server';
import { del, get, put } from '@vercel/blob';
import { badRequest, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { canCheckPeriod, findTask, periodRecorder, saveDone } from '@/lib/checklist/period-store';
import type { StoreId } from '@/lib/types';
import { kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// 주간 · 월간 업무 사진(2026-12-16) — 오늘 업무의 ../../photo 와 같은 규칙: 앱 안 카메라 JPEG 만, 시각은 서버 기준, private Blob, 90일 보관.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  const taskId = Number(form?.get('taskId'));
  if (!(file instanceof File) || file.type !== 'image/jpeg' || file.size === 0) return badRequest('사진을 받지 못했습니다.');
  if (file.size > MAX_BYTES) return badRequest('사진 용량이 너무 큽니다.');
  if (!Number.isInteger(taskId)) return badRequest('요청이 올바르지 않습니다.');
  let path: string | null = null;
  try {
    const task = await findTask(a.svc, taskId);
    if (!task) return badRequest('없어진 업무입니다. 새로고침해 주세요.');
    const by = await periodRecorder(a, task.store, form?.get('staffId'));
    if ('error' in by) return NextResponse.json({ error: by.error }, { status: by.status });
    const blob = await put(`checklist/${task.store}/${task.period}/${kstToday()}-${taskId}-${Date.now()}.jpg`, file, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false });
    path = blob.pathname;
    const { check, already } = await saveDone(a, task, by, { path, at: new Date().toISOString() });
    if (already) await del(path).catch(() => undefined); // 그사이 다른 사람이 끝냈다 — 남길 기록은 하나
    return NextResponse.json({ check });
  } catch (e) {
    if (path) await del(path).catch(() => undefined);
    return dbError(e as Error);
  }
}

// GET ?checkId= — 사진 보기. 운영진 또는 그 지점 업무를 체크할 수 있는 사람만.
export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const checkId = Number(new URL(req.url).searchParams.get('checkId'));
  if (!Number.isInteger(checkId)) return badRequest('요청이 올바르지 않습니다.');
  const { data, error } = await a.svc.from('checklist_period_checks').select('photo_path, checklist_period_tasks(store)').eq('id', checkId).maybeSingle();
  if (error) return dbError(error);
  if (!data?.photo_path) return NextResponse.json({ error: '사진이 없습니다.' }, { status: 404 });
  const store = (data.checklist_period_tasks as unknown as { store: StoreId }).store;
  if (!a.editor && !(await canCheckPeriod(a, store))) return forbid('볼 수 있는 권한이 없습니다.');
  const blob = await get(data.photo_path, { access: 'private' });
  if (!blob) return NextResponse.json({ error: '사진이 없습니다.' }, { status: 404 });
  return new NextResponse(blob.stream, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}

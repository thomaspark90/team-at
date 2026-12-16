import { NextResponse } from 'next/server';
import { del, get, put } from '@vercel/blob';
import { badRequest, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { canCheckPeriod, findTask, periodRecorder, saveDone } from '@/lib/checklist/period-store';
import { hasPeriod } from '@/lib/checklist/period';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 주간 · 월간 업무 사진(2026-12-16) — 오늘 업무의 ../../photo 와 같은 규칙: 앱 안 카메라 JPEG 만, 시각은 서버 기준, private Blob, 90일 보관.
const MAX_BYTES = 4 * 1024 * 1024;

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const form = await req.formData().catch(() => null);
  const file = form?.get('photo');
  const itemId = Number(form?.get('itemId'));
  const store = form?.get('store');
  const due = form?.get('due');
  if (!(file instanceof File) || file.type !== 'image/jpeg' || file.size === 0) return badRequest('사진을 받지 못했습니다.');
  if (file.size > MAX_BYTES) return badRequest('사진 용량이 너무 큽니다.');
  if (!isStore(store) || !hasPeriod(store) || typeof due !== 'string' || !Number.isInteger(itemId)) return badRequest('요청이 올바르지 않습니다.');
  let path: string | null = null;
  try {
    const by = await periodRecorder(a, store, form?.get('staffId'));
    if ('error' in by) return NextResponse.json({ error: by.error }, { status: by.status });
    const found = await findTask(a, store, itemId, due);
    if (!found) return badRequest('바뀐 업무입니다. 새로고침해 주세요.');
    const blob = await put(`checklist/${store}/${found.task.due}/${found.task.shiftType}-${itemId}-${Date.now()}.jpg`, file, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false });
    path = blob.pathname;
    const { check, already } = await saveDone(a, found, by, { path, at: new Date().toISOString() });
    if (already) await del(path).catch(() => undefined); // 그사이 다른 사람이 끝냈다 — 남길 기록은 하나
    return NextResponse.json({ check });
  } catch (e) {
    if (path) await del(path).catch(() => undefined);
    return dbError(e as Error);
  }
}

// GET ?checkId=&source=run|late — 사진 보기. 운영진 또는 그 지점 업무를 체크할 수 있는 사람만. 주간 · 월간 업무의 사진만 연다.
export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const q = new URL(req.url).searchParams;
  const checkId = Number(q.get('checkId'));
  if (!Number.isInteger(checkId)) return badRequest('요청이 올바르지 않습니다.');
  const { data, error } = await a.svc
    .from(q.get('source') === 'late' ? 'checklist_late_checks' : 'checklist_checks')
    .select('photo_path, checklist_items(store, frequency)')
    .eq('id', checkId)
    .maybeSingle();
  if (error) return dbError(error);
  if (!data?.photo_path) return NextResponse.json({ error: '사진이 없습니다.' }, { status: 404 });
  const item = data.checklist_items as unknown as { store: StoreId; frequency: string };
  if (!a.editor && (item.frequency === 'daily' || !(await canCheckPeriod(a, item.store)))) return forbid('볼 수 있는 권한이 없습니다.');
  const blob = await get(data.photo_path, { access: 'private' });
  if (!blob) return NextResponse.json({ error: '사진이 없습니다.' }, { status: 404 });
  return new NextResponse(blob.stream, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
}

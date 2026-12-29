import { NextResponse } from 'next/server';
import { isShiftType } from '@/lib/checklist/types';
import { badRequest, dbError, isDeviceFor, recordedBy, requireChecklistActor } from '@/lib/checklist/access';
import { itemsDue, LEAD_ONLY_SUBMIT } from '@/lib/checklist/logic';
import { loadCrews } from '@/lib/checklist/crew';
import { loadItems, openRun } from '@/lib/checklist/queries';
import { notifySubmitted } from '@/lib/checklist/submit-notify';
import { afterResponse } from '@/lib/after-response';
import { isStore } from '@/lib/schedule/access';

export const runtime = 'nodejs';

// POST { store, date, shiftType } — 제출(그 조 누구나. LEAD_ONLY_SUBMIT 을 켜면 책임자만). 빠진 항목이 있어도 제출되며('미완료'로 남는다), 그 시점 항목을 함께 저장해 기록을 고정한다.
export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  if (!b || !isStore(b.store) || !isShiftType(b.shiftType)) return badRequest('요청이 올바르지 않습니다.');
  const by = await recordedBy(a, b.store, b.staffId, { anyStore: true }); // 공용 기기면 확정한 근무자 이름으로 남긴다
  if ('error' in by) return badRequest(by.error);
  const run = await openRun(a.svc, a, { store: b.store, date: b.date, shiftType: b.shiftType, pickedStaffId: by.staffId });
  if ('error' in run) return NextResponse.json({ error: run.error }, { status: run.status });
  if (LEAD_ONLY_SUBMIT && !a.editor && !isDeviceFor(a, b.store)) {
    const crews = await loadCrews(a.svc, b.date);
    if (crews.of(b.store, b.shiftType).leadId !== a.staffId) return NextResponse.json({ error: '제출은 오늘의 책임자가 합니다.' }, { status: 403 });
  }

  const items = await loadItems(a.svc, b.store);
  const due = itemsDue(items.filter((i) => i.shiftType === b.shiftType), b.date);
  // 2026-12-11 대표 결정: 다 하지 않아도 제출한다 — 체크하지 않은 항목은 기록에 '미완료'로 남는다(못 한 사유는 받지 않는다).

  const submittedAt = new Date().toISOString();
  const { data: saved, error } = await a.svc
    .from('checklist_runs')
    .update({ submitted_at: submittedAt, submitted_by_name: by.name, items_snapshot: due })
    .eq('id', run.runId)
    .is('submitted_at', null)
    .select('id');
  if (error) return dbError(error);
  // 오픈 · 마감 제출 알림 — 두 기기에서 동시에 눌러도 실제로 저장된 한 번만
  if (saved?.length) {
    afterResponse('체크리스트 제출 알림', () => notifySubmitted(a.svc, { runId: run.runId, store: b.store, date: b.date, shiftType: b.shiftType, byName: by.name, items: due }));
  }
  return NextResponse.json({ submittedAt, submittedByName: by.name });
}

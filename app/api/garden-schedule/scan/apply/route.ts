import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleEditor } from '@/lib/schedule/access';
import { planLocked } from '@/lib/schedule/sheet-sync/lock';
import { segmentError, weekDays, weekStartOf } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { isYmd } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// POST { store, weekStart, items: [{ staffId, date, start, end }] } — 이미지 판독 확정분을 계획으로 넣는다.
// 덮어쓰지 않는다(2026-12-15 대표 지시): 이 지점에 이미 계획이 있는 사람·날짜는 통째로 건너뛰고 skipped 로 돌려준다.
export async function POST(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isStore(b?.store)) return badRequest('지점을 선택하세요.');
  if (!isYmd(b?.weekStart)) return badRequest('주가 올바르지 않습니다.');
  if (!Array.isArray(b?.items) || !b.items.length) return badRequest('저장할 근무가 없습니다.');
  const store = b.store;
  {
    const locked = await planLocked(a.svc, store);
    if (locked) return locked;
  }
  const days = weekDays(weekStartOf(b.weekStart));

  const cells = new Map<string, { staffId: number; date: string; segments: Segment[] }>();
  for (const x of b.items) {
    const staffId = Number(x?.staffId);
    const date = x?.date;
    if (!Number.isInteger(staffId) || !days.includes(date)) return badRequest('이번 주 밖의 날짜나 잘못된 근무자가 있습니다.');
    const k = `${staffId}|${date}`;
    const c = cells.get(k) ?? { staffId, date, segments: [] as Segment[] };
    c.segments.push({ start: Number(x?.start), end: Number(x?.end) });
    cells.set(k, c);
  }
  for (const c of Array.from(cells.values())) {
    const err = segmentError(c.segments);
    if (err) return badRequest(`${c.date}: ${err}`);
  }

  const ids = Array.from(new Set(Array.from(cells.values()).map((c) => c.staffId)));
  const [staffRes, existRes] = await Promise.all([
    a.svc.from('schedule_staff').select('id').in('id', ids).eq('active', true),
    a.svc.from('schedule_shifts').select('staff_id, work_date').eq('store', store).eq('kind', 'plan').gte('work_date', days[0]).lte('work_date', days[6]),
  ]);
  if (staffRes.error) return dbError(staffRes.error);
  if (existRes.error) return dbError(existRes.error);
  const known = new Set((staffRes.data ?? []).map((s) => Number(s.id)));
  if (ids.some((id) => !known.has(id))) return badRequest('명부에 없거나 퇴사한 근무자가 있습니다.');
  const existing = new Set((existRes.data ?? []).map((r) => `${r.staff_id}|${r.work_date}`));

  const skipped: { staffId: number; date: string }[] = [];
  const rows: Record<string, unknown>[] = [];
  for (const [k, c] of Array.from(cells)) {
    if (existing.has(k)) {
      skipped.push({ staffId: c.staffId, date: c.date });
      continue;
    }
    for (const s of c.segments) rows.push({ work_date: c.date, store, staff_id: c.staffId, kind: 'plan', start_min: s.start, end_min: s.end, updated_by: a.email });
  }
  if (rows.length) {
    const { error } = await a.svc.from('schedule_shifts').insert(rows);
    if (error) return dbError(error);
  }
  return NextResponse.json({ ok: true, inserted: rows.length, cells: cells.size - skipped.length, skipped });
}

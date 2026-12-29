import type { SupabaseClient } from '@supabase/supabase-js';
import { sendPushToUsers } from '@/lib/notify';
import { fmtMd } from '@/lib/teaching/kst';
import type { Adjustment } from './adjust';
import type { Segment } from './types';

// 근무 변동의 DB 쪽 — 그날 근무 읽기 · 실제 근무로 반영 · 본인 알림. 규칙은 adjust.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */
export const toAdjustment = (r: any): Adjustment => ({
  id: Number(r.id),
  store: r.store,
  staffId: Number(r.staff_id),
  date: r.work_date,
  kind: r.kind,
  minutes: Number(r.minutes),
  result: r.result_start != null && r.result_end != null ? { start: Number(r.result_start), end: Number(r.result_end) } : null,
  reason: r.reason ?? '',
  note: r.note ?? '',
  status: r.status,
  source: r.source,
  requestedAt: r.requested_at,
  decisionNote: r.decision_note ?? '',
});

export interface DayShift {
  plan: Segment | null;
  actual: Segment | null;
  off: boolean; // 실제 = 쉬었음
  split: boolean; // 하루에 구간이 여럿 — 여기서는 고치지 않는다
}
const seg = (r: any): Segment => ({ start: Number(r.start_min), end: Number(r.end_min) });

/** 한 지점 · 하루의 사람별 계획 · 실제 */
export async function loadDay(svc: SupabaseClient, store: string, date: string): Promise<Map<number, DayShift> | { error: string }> {
  const { data, error } = await svc.from('schedule_shifts').select('staff_id, kind, start_min, end_min, is_off').eq('store', store).eq('work_date', date);
  if (error) return { error: error.message };
  const out = new Map<number, DayShift>();
  for (const r of data ?? []) {
    const id = Number(r.staff_id);
    const d = out.get(id) ?? { plan: null, actual: null, off: false, split: false };
    if (r.kind === 'plan') {
      if (d.plan) d.split = true;
      else d.plan = seg(r);
    } else if (r.is_off) d.off = true;
    else if (d.actual) d.split = true;
    else d.actual = seg(r);
    out.set(id, d);
  }
  return out;
}
/** 변동을 얹을 바탕 — 실제 기록이 있으면 그것, 없으면 계획 */
export const baseOf = (d: DayShift | undefined): Segment | null => (d && !d.off ? (d.actual ?? d.plan) : null);

/** 그날 실제 근무를 통째로 바꾼다 */
export async function writeActual(svc: SupabaseClient, m: { store: string; date: string; staffId: number; by: string }, r: { segment: Segment | null; off: boolean }): Promise<string | null> {
  const match = { work_date: m.date, store: m.store, staff_id: m.staffId, kind: 'actual' };
  const { error: dErr } = await svc.from('schedule_shifts').delete().match(match);
  if (dErr) return dErr.message;
  const row: Record<string, unknown> = r.off || !r.segment ? { ...match, is_off: true, updated_by: m.by } : { ...match, start_min: r.segment.start, end_min: r.segment.end, updated_by: m.by };
  const { error } = await svc.from('schedule_shifts').insert(row);
  return error?.message ?? null;
}

/** 본인에게 푸시 — 계정이 이어진 근무자만. 실패해도 기록은 남는다 */
export async function notifyStaff(svc: SupabaseClient, staffId: number, date: string, title: string, body: string): Promise<void> {
  try {
    const { data } = await svc.from('schedule_staff').select('user_id').eq('id', staffId).maybeSingle();
    if (data?.user_id) await sendPushToUsers(svc, [data.user_id as string], { title, body: `${fmtMd(date)} · ${body}`, url: '/garden/schedule' });
  } catch (e) {
    console.error('[schedule-adjust] 알림 실패:', (e as Error).message);
  }
}

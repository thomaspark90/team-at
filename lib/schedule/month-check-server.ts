import type { SupabaseClient } from '@supabase/supabase-js';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { sendPushToUsers } from '@/lib/notify';
import { dayChanges, type CheckRow, type DayChange } from './month-check';
import { monthRange } from './monthly';

// 월말 본인 확인의 DB 쪽 — 그 달 변동 읽기 · 요청/답 행 · 운영진 알림. 규칙은 month-check.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */
export const toCheck = (r: any): CheckRow => ({
  staffId: Number(r.staff_id),
  month: r.month,
  requestedAt: r.requested_at,
  answer: r.answer ?? null,
  digest: r.digest ?? '',
  note: r.note ?? '',
});

export interface ChangeDetail extends DayChange {
  reasons: string[]; // 그날 승인 · 운영진 기록의 사유와 메모
}

/** 그 달 변동 — 두 지점을 합친 사람별 내역(본인 확인은 지점이 아니라 사람 단위). staffId 를 주면 그 사람만 */
export async function loadChanges(svc: SupabaseClient, month: string, staffId?: number): Promise<ChangeDetail[]> {
  const [from, to] = monthRange(month);
  const shifts = (kind: 'plan' | 'actual') => {
    const q = svc.from('schedule_shifts').select('work_date, store, staff_id, kind, start_min, end_min, is_off').eq('kind', kind).gte('work_date', from).lte('work_date', to);
    return (staffId == null ? q : q.eq('staff_id', staffId)).order('id').limit(5000);
  };
  const adjQ = svc.from('schedule_adjustments').select('staff_id, store, work_date, reason, note').eq('status', 'approved').gte('work_date', from).lte('work_date', to);
  const [plan, actual, adj] = await Promise.all([shifts('plan'), shifts('actual'), (staffId == null ? adjQ : adjQ.eq('staff_id', staffId)).order('id')]);
  const failed = plan.error ?? actual.error ?? adj.error;
  if (failed) throw new Error(failed.message);
  const list = dayChanges(
    [...(plan.data ?? []), ...(actual.data ?? [])].map((r: any) => ({ date: r.work_date, store: r.store, staffId: Number(r.staff_id), kind: r.kind, start: r.start_min ?? undefined, end: r.end_min ?? undefined, isOff: r.is_off })),
  );
  const reasons = new Map<string, string[]>();
  for (const a of adj.data ?? []) {
    const key = `${a.staff_id}|${a.work_date}|${a.store}`;
    const text = [a.reason, a.note].filter(Boolean).join(' · ');
    if (text) reasons.set(key, [...(reasons.get(key) ?? []), text]);
  }
  return list.map((c) => ({ ...c, reasons: reasons.get(`${c.staffId}|${c.date}|${c.store}`) ?? [] }));
}

/** 운영진 · 대표에게 푸시 — 실패해도 답은 남는다 */
export async function notifyEditors(svc: SupabaseClient, title: string, body: string, url: string): Promise<void> {
  try {
    const { data: editors } = await svc.from('schedule_editors').select('email');
    const emails = Array.from(new Set([OWNER_EMAIL, ...(editors ?? []).map((e) => e.email as string)].map((e) => e.toLowerCase())));
    const { data: subs } = await svc.from('push_subscriptions').select('user_id').in('email', emails);
    const ids = Array.from(new Set((subs ?? []).map((r) => r.user_id as string | null).filter((v): v is string => !!v)));
    await sendPushToUsers(svc, ids, { title, body, url });
  } catch (e) {
    console.error('[month-check] 알림 실패:', (e as Error).message);
  }
}

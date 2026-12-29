import type { SupabaseClient } from '@supabase/supabase-js';
import { weekDays } from './time';
import { snapshotOf } from './publish-diff';
import type { Shift } from './types';

// 주 배포 · 배포 취소 — 주 「배포」 버튼(api/garden-schedule/publish)과 달 확정(api/garden-schedule/month-confirm)이 같이 쓴다.
// 배포할 때 계획 스냅샷을 남긴다. 직전 스냅샷과 다르면 prev 로 밀어 '지난 배포 후 바뀐 칸'을 직원에게 보여 준다.
// 배포 취소는 스냅샷을 지우지 않는다(다시 배포할 때 비교 기준).
export async function setWeekPublished(svc: SupabaseClient, store: string, weekStart: string, publish: boolean, email: string): Promise<{ message: string } | null> {
  const row: Record<string, unknown> = {
    store,
    week_start: weekStart,
    status: publish ? 'published' : 'draft',
    published_at: publish ? new Date().toISOString() : null,
    published_by: publish ? email : null,
  };
  if (publish) {
    const days = weekDays(weekStart);
    const [{ data: cur }, { data: plan, error: pErr }] = await Promise.all([
      svc.from('schedule_weeks').select('snapshot').eq('store', store).eq('week_start', weekStart).maybeSingle(),
      svc.from('schedule_shifts').select('work_date, staff_id, start_min, end_min, is_off').eq('store', store).eq('kind', 'plan').gte('work_date', days[0]).lte('work_date', days[6]),
    ]);
    if (pErr) return pErr;
    const snapshot = snapshotOf(
      (plan ?? []).map((s) => ({ date: s.work_date, staffId: Number(s.staff_id), start: s.start_min ?? undefined, end: s.end_min ?? undefined, isOff: s.is_off }) as Shift),
    );
    row.snapshot = snapshot;
    if (cur?.snapshot && JSON.stringify(cur.snapshot) !== JSON.stringify(snapshot)) row.prev_snapshot = cur.snapshot;
  }
  const { error } = await svc.from('schedule_weeks').upsert(row, { onConflict: 'store,week_start' });
  return error ?? null;
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { sendPushToUsers } from '@/lib/notify';
import type { StoreId } from '@/lib/types';
import { unfinishedItems } from './logic';
import { toCheck } from './queries';
import { loadShifts } from './shifts';
import { alertsOnSubmit, reviewLine, SUBMIT_ALERT_TEST, submitAlertText } from './submit-alert';
import type { ChecklistItem, ShiftType } from './types';

// 오픈 · 마감 제출 알림(2026-12-15 대표 지시) — 운영진(schedule_editors) + 그 지점 체크리스트 관리 담당에게 앱 푸시만. 이메일은 보내지 않는다.
// 시험 기간에는 대표에게만 간다(submit-alert.ts 의 SUBMIT_ALERT_TEST).
// 푸시를 켠 기기에만 간다(체크리스트 설정 화면에서 켠다). 실패해도 제출은 막지 않는다(afterResponse 에서 부른다).

/** 받는 사람 — 시험 중이면 대표만, 아니면 운영진 + 그 지점 관리 담당(겹치면 한 번) */
export const submitAlertEmails = (editors: string[], managers: string[], test: boolean = SUBMIT_ALERT_TEST): string[] =>
  test ? [OWNER_EMAIL] : Array.from(new Set([...editors, ...managers].map((e) => e.toLowerCase())));

export async function notifySubmitted(
  svc: SupabaseClient,
  n: { runId: number; store: StoreId; date: string; shiftType: ShiftType; byName: string; items: ChecklistItem[] },
) {
  const shift = (await loadShifts(svc, n.store)).find((s) => s.key === n.shiftType);
  if (!shift || !alertsOnSubmit(shift)) return;

  const [checks, editors, managers, waiting, closed] = await Promise.all([
    svc.from('checklist_checks').select('*').eq('run_id', n.runId),
    svc.from('schedule_editors').select('email'),
    svc.from('checklist_managers').select('email').eq('store', n.store),
    svc.from('schedule_adjustments').select('id', { count: 'exact', head: true }).eq('store', n.store).eq('status', 'pending'),
    svc.from('schedule_day_closes').select('work_date').eq('store', n.store).eq('work_date', n.date).maybeSingle(),
  ]);
  const failed = checks.error ?? editors.error ?? managers.error;
  if (failed) throw new Error(failed.message);
  const emailsOf = (rows: { email: string }[] | null) => (rows ?? []).map((r) => r.email);
  const emails = submitAlertEmails(emailsOf(editors.data), emailsOf(managers.data));
  if (!emails.length) return;

  const { data: subs, error } = await svc.from('push_subscriptions').select('user_id, email').in('email', emails);
  if (error) throw new Error(error.message);
  // 근무 정리 줄은 그 화면을 열 수 있는 대표 · 운영진에게만 붙인다. 이 줄을 못 읽어도 제출 알림은 보낸다
  const reviewers = new Set([OWNER_EMAIL, ...emailsOf(editors.data)].map((e) => e.toLowerCase()));
  const rows = (subs ?? []) as { user_id: string | null; email: string }[];
  const idsOf = (reviewer: boolean) => Array.from(new Set(rows.filter((r) => reviewers.has(r.email.toLowerCase()) === reviewer).map((r) => r.user_id).filter((v): v is string => !!v)));
  if (waiting.error ?? closed.error) console.error('[checklist] 근무 정리 줄 생략:', (waiting.error ?? closed.error)!.message);
  const extra = waiting.error ?? closed.error ? '' : reviewLine({ rule: shift.rule, closed: !!closed.data, waiting: waiting.count ?? 0 });
  const left = unfinishedItems(n.items, (checks.data ?? []).map(toCheck)).map((i) => i.label);
  const alert = submitAlertText({ store: n.store, shiftName: shift.name, byName: n.byName, total: n.items.length, left });
  const url = '/garden/checklist/overview';
  await Promise.all([
    sendPushToUsers(svc, idsOf(true), { ...alert, body: [alert.body, extra].filter(Boolean).join('\n'), url }),
    sendPushToUsers(svc, idsOf(false), { ...alert, url }),
  ]);
}

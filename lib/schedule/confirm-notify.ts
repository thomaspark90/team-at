import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_URL } from '@/lib/app-url';
import { notifyGardenEvent, sendPushToUsers } from '@/lib/notify';
import { addDays } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { monthLabel } from './month-confirm';
import { fmtMin } from './time';

// 달 확정 알림(2026-12-29 대표 지시) — 달을 확정할 때만 보낸다(주 「배포」 · 초안 확정은 조용하다).
//  · 앱 푸쉬: 확정된 주에 그 지점 근무가 잡힌 직원(계정이 연결되고 알림을 켠 사람)
//  · 이메일 : 팀 공용 메일함 한 곳에 확정 내용(날짜별 근무자 · 시각)
// 알림이 실패해도 확정은 그대로 둔다.
export const SCHEDULE_MAILBOX = 'service@team-at.space';
// 발신도 같은 공용 주소(2026-12-29 대표 지시) — team-at.space 가 Resend 에 인증돼 있어야 나간다.
export const SCHEDULE_MAIL_FROM = `가든서비스 <${SCHEDULE_MAILBOX}>`;

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const dayLabel = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8))}(${DOW[new Date(ymd + 'T00:00:00Z').getUTCDay()]})`;

export interface ConfirmedShift {
  date: string;
  name: string;
  start: number;
  end: number;
}

/** 메일 본문 — 날짜별 한 줄, 출근 순 */
export function confirmMailHtml(title: string, by: string, shifts: ConfirmedShift[], url: string): string {
  const days = Array.from(new Set(shifts.map((s) => s.date))).sort();
  const rows = days
    .map((d) => {
      const people = shifts
        .filter((s) => s.date === d)
        .sort((a, b) => a.start - b.start || a.end - b.end || a.name.localeCompare(b.name, 'ko'))
        .map((s) => `${esc(s.name)} ${fmtMin(s.start)}–${fmtMin(s.end)}`)
        .join(' · ');
      return `<tr><td style="padding:6px 14px 6px 0;white-space:nowrap;vertical-align:top;border-bottom:1px solid #e5e5e5">${dayLabel(d)}</td><td style="padding:6px 0;border-bottom:1px solid #e5e5e5">${people}</td></tr>`;
    })
    .join('');
  return `<div style="font-family:sans-serif;font-size:14px;color:#111"><p><strong>${esc(title)}</strong>이 확정되어 직원에게 공개됐습니다.</p><p style="color:#666">확정: ${esc(by)}</p><table style="border-collapse:collapse">${rows}</table><p><a href="${url}">근무표 열기</a></p></div>`;
}

export async function notifyMonthConfirmed(svc: SupabaseClient, n: { store: StoreId; month: string; weeks: string[]; byEmail: string }) {
  try {
    const from = n.weeks[0];
    const to = addDays(n.weeks[n.weeks.length - 1], 6);
    const [{ data: rows }, { data: staff }] = await Promise.all([
      svc.from('schedule_shifts').select('work_date, staff_id, start_min, end_min').eq('store', n.store).eq('kind', 'plan').eq('is_off', false).not('start_min', 'is', null).gte('work_date', from).lte('work_date', to).limit(5000),
      svc.from('schedule_staff').select('id, name, user_id'),
    ]);
    const byId = new Map((staff ?? []).map((s) => [Number(s.id), s as { name: string; user_id: string | null }]));
    const shifts: ConfirmedShift[] = (rows ?? []).map((r) => ({ date: r.work_date as string, name: byId.get(Number(r.staff_id))?.name ?? '?', start: r.start_min as number, end: r.end_min as number }));
    const userIds = Array.from(new Set((rows ?? []).map((r) => byId.get(Number(r.staff_id))?.user_id).filter((v): v is string => !!v)));
    const title = `${monthLabel(n.month)} ${STORES.find((s) => s.id === n.store)?.label ?? n.store} 스케줄`;
    const url = `${APP_URL}/garden/schedule`;
    const byName = (staff ?? []).length ? await confirmerName(svc, n.byEmail) : n.byEmail.split('@')[0];
    const push = { title: `${title}이 나왔어요`, body: '근무표에서 내 근무를 확인해 주세요.', url };
    await Promise.allSettled([
      sendPushToUsers(svc, userIds, push),
      notifyGardenEvent(svc, { emails: [SCHEDULE_MAILBOX], subject: `[가든서비스] ${title} 확정`, html: confirmMailHtml(title, byName, shifts, url), push, from: SCHEDULE_MAIL_FROM }),
    ]);
  } catch (e) {
    console.error('[schedule] 확정 알림 실패:', e);
  }
}

async function confirmerName(svc: SupabaseClient, email: string): Promise<string> {
  const { data } = await svc.from('profiles').select('display_name, user_id').limit(500);
  const { data: users } = await svc.auth.admin.listUsers({ page: 1, perPage: 500 });
  const id = users?.users.find((u) => u.email?.toLowerCase() === email)?.id;
  return ((data ?? []).find((p) => p.user_id === id)?.display_name as string | undefined) ?? email.split('@')[0];
}

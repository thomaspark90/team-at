import type { SupabaseClient } from '@supabase/supabase-js';
import { notifyGardenEvent, sendPushToUsers } from '@/lib/notify';

// 체크리스트 알림 보내기 공용 — 의견 알림과 기한 · 미제출 알림이 함께 쓴다. 이메일 + 웹푸시.
// 간편 계정(내부 이메일 acct-…)은 메일함이 없어 메일을 보내지 않고 푸시만 보낸다.

const isSimple = (email: string) => email.startsWith('acct-');

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export async function notifyPeople(svc: SupabaseClient, n: { emails: string[]; subject: string; html: string; push: { title: string; body: string; url: string } }) {
  const simple = n.emails.filter(isSimple);
  if (simple.length) {
    const { data: subs } = await svc.from('push_subscriptions').select('user_id').in('email', simple);
    const ids = Array.from(new Set((subs ?? []).map((r: { user_id: string | null }) => r.user_id).filter((v): v is string => !!v)));
    await sendPushToUsers(svc, ids, n.push).catch((e) => console.error('[checklist] 푸시 실패:', e));
  }
  await notifyGardenEvent(svc, { ...n, emails: n.emails.filter((e) => !isSimple(e)) });
}

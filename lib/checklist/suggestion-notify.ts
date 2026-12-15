import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_URL } from '@/lib/app-url';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { esc, notifyPeople } from './notify-people';
import { STORES, type StoreId } from '@/lib/types';

// 체크리스트 항목 제안 알림(2026-12-11) — 그 지점 체크리스트 관리 담당 + 운영진(schedule_editors) + 대표에게 이메일·웹푸시.
// 어떤 실패도 제안 저장을 막지 않는다(afterResponse 에서 부른다).

export async function suggestionRecipients(svc: SupabaseClient, store: StoreId): Promise<string[]> {
  const [{ data: managers }, { data: editors }] = await Promise.all([
    svc.from('checklist_managers').select('email').eq('store', store),
    svc.from('schedule_editors').select('email'),
  ]);
  const all = [...(managers ?? []), ...(editors ?? [])].map((r: { email: string }) => r.email.toLowerCase());
  return Array.from(new Set([...all, OWNER_EMAIL]));
}

export async function notifySuggestion(
  svc: SupabaseClient,
  n: { store: StoreId; shiftLabel: string; itemLabel: string; body: string; byName: string },
) {
  const emails = await suggestionRecipients(svc, n.store);
  const storeLabel = STORES.find((s) => s.id === n.store)?.label ?? n.store;
  const url = '/garden/checklist/items?tab=suggestions';
  const push = { title: `체크리스트 의견 · ${storeLabel}`, body: `${n.itemLabel} — ${n.body} (${n.byName})`, url };
  await notifyPeople(svc, {
    emails,
    subject: `[체크리스트 의견] ${storeLabel} ${n.shiftLabel} · ${n.itemLabel}`,
    html: `
      <div style="font-family:sans-serif;font-size:14px;line-height:1.7">
        <p><strong>${esc(storeLabel)} ${esc(n.shiftLabel)} · ${esc(n.itemLabel)}</strong></p>
        <p>${esc(n.body)}</p>
        <p>보낸 사람: ${esc(n.byName)}</p>
        <p><a href="${APP_URL}${url}">의견 열기 →</a></p>
      </div>`,
    push,
  });
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { APP_URL } from '@/lib/app-url';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { addDays, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { alertForToday, alertText, isMorning, type AlertKind, type PendingShift } from './alerts';
import { deadlineOf, isClosedDay, itemsDue, kstHm, STORE_START, unfinishedItems } from './logic';
import { loadRules } from './hours';
import { esc, notifyPeople } from './notify-people';
import { loadFrozen, loadItems, toCheck } from './queries';
import { loadShifts } from './shifts';
import type { ChecklistItem } from './types';

// 기한 · 미제출 알림 보내기(2026-12-15) — 크론이 10분마다 부른다. 언제 보낼지는 alerts.ts(순수).
// 받는 사람 = 그 지점 체크리스트 관리 담당. 아무도 없으면 대표. 운영을 시작한 지점(STORE_START)만 본다.

export interface SentAlert {
  store: StoreId;
  date: string;
  kind: AlertKind;
  title: string;
  body: string;
  to: number;
}

/** 그날 제출하지 않은 조 — 할 업무가 있는 조만 */
async function pendingShifts(svc: SupabaseClient, store: StoreId, date: string, today: string): Promise<PendingShift[]> {
  const [items, shifts, frozen, runsRes] = await Promise.all([
    loadItems(svc, store),
    loadShifts(svc, store),
    loadFrozen(svc),
    svc.from('checklist_runs').select('id, shift_type, submitted_at, items_snapshot').eq('store', store).eq('work_date', date),
  ]);
  if (runsRes.error) throw new Error(runsRes.error.message);
  const runs = runsRes.data ?? [];
  const { data: checks, error } = runs.length
    ? await svc.from('checklist_checks').select('*').in('run_id', runs.map((r) => r.id))
    : { data: [], error: null };
  if (error) throw new Error(error.message);
  const out: PendingShift[] = [];
  for (const s of shifts) {
    const run = runs.find((r) => r.shift_type === s.key);
    if (run?.submitted_at) continue;
    const kept = date < today ? (run?.items_snapshot as ChecklistItem[] | null | undefined) : null;
    const due = kept ?? (date <= (frozen[store] ?? '') ? [] : itemsDue(items.filter((i) => i.shiftType === s.key), date));
    if (!due.length) continue;
    const left = unfinishedItems(due, (checks ?? []).filter((c) => c.run_id === run?.id).map(toCheck)).length;
    out.push({ name: s.name, done: due.length - left, total: due.length });
  }
  return out;
}

async function recipients(svc: SupabaseClient, store: StoreId): Promise<string[]> {
  const { data, error } = await svc.from('checklist_managers').select('email').eq('store', store);
  if (error) throw new Error(error.message);
  const list = Array.from(new Set((data ?? []).map((r: { email: string }) => r.email.toLowerCase())));
  return list.length ? list : [OWNER_EMAIL];
}

/** dry = 보낼 것만 계산하고 기록 · 발송하지 않는다 */
export async function runChecklistAlerts(svc: SupabaseClient, opts: { dry?: boolean; now?: Date } = {}): Promise<SentAlert[]> {
  const now = opts.now ?? new Date();
  const today = kstToday(now);
  const hm = kstHm(now);
  const yesterday = addDays(today, -1);
  const { deadlines, closed } = await loadRules(svc);
  const out: SentAlert[] = [];

  for (const { id: store, label } of STORES) {
    const start = STORE_START[store];
    if (!start) continue;
    const jobs: { date: string; kind: AlertKind }[] = [];
    const kind = alertForToday(deadlineOf(deadlines, store, today), today, hm);
    if (kind) jobs.push({ date: today, kind });
    if (isMorning(hm)) jobs.push({ date: yesterday, kind: 'missed' });

    for (const job of jobs) {
      if (job.date < start || isClosedDay(store, job.date, closed)) continue;
      const { data: sent, error } = await svc.from('checklist_alerts').select('kind').eq('store', store).eq('work_date', job.date).eq('kind', job.kind).maybeSingle();
      if (error) throw new Error(error.message);
      if (sent) continue;
      const pending = await pendingShifts(svc, store, job.date, today);
      if (!pending.length) continue;
      const text = alertText(job.kind, label, deadlineOf(deadlines, store, job.date), pending, job.date !== today);
      const to = await recipients(svc, store);
      if (!opts.dry) {
        // 먼저 자리를 잡고 보낸다 — 크론이 겹쳐 돌아도 두 번 가지 않는다
        const { error: claim } = await svc.from('checklist_alerts').insert({ store, work_date: job.date, kind: job.kind });
        if (claim?.code === '23505') continue;
        if (claim) throw new Error(claim.message);
        const url = job.kind === 'before' ? '/garden/checklist' : '/garden/checklist/overview';
        await notifyPeople(svc, {
          emails: to,
          subject: `[체크리스트] ${text.title}`,
          html: `<div style="font-family:sans-serif;font-size:14px;line-height:1.7"><p><strong>${esc(text.title)}</strong> · ${job.date}</p><p>${esc(text.body)}</p><p><a href="${APP_URL}${url}">체크리스트 열기 →</a></p></div>`,
          push: { ...text, url },
        });
      }
      out.push({ store, date: job.date, kind: job.kind, ...text, to: to.length });
    }
  }
  return out;
}

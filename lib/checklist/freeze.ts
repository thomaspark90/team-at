import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';
import { loadRules } from './hours';
import { isClosedDay, itemsDue, STORE_START, type ClosedDays } from './logic';
import { loadFrozen, loadItems } from './queries';
import type { ChecklistItem, ShiftType } from './types';

// 지난 날 목록 고정(2026-12-15) — 제출하지 않은 날은 「지금 업무 목록」으로 계산돼, 업무를 고치면 과거 완수율이 바뀌었다.
// 목록은 고칠 때만 바뀌므로, 고치기 직전에 어제까지를 고정하면 크론 없이도 그날 목록이 남는다. 업무를 쓰는 모든 라우트가 먼저 부른다.

export interface FrozenDay {
  date: string;
  shiftType: ShiftType;
  items: ChecklistItem[];
}

/** 순수 계산 — from~to 의 날짜 · 조별 업무. 할 업무가 없는 날은 만들지 않는다. */
export function daysToFreeze(items: ChecklistItem[], store: StoreId, from: string, to: string, closed?: ClosedDays): FrozenDay[] {
  const shiftTypes = Array.from(new Set(items.map((i) => i.shiftType)));
  const out: FrozenDay[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (isClosedDay(store, date, closed)) continue;
    for (const shiftType of shiftTypes) {
      const due = itemsDue(items.filter((i) => i.shiftType === shiftType), date);
      if (due.length) out.push({ date, shiftType, items: due });
    }
  }
  return out;
}

/** 어제까지 고정한다. 이미 했으면 조회 한 번으로 끝난다. 실패하면 던진다 — 부르는 쪽은 업무를 고치지 말아야 한다. */
export async function freezePast(svc: SupabaseClient, store: StoreId): Promise<void> {
  const start = STORE_START[store];
  if (!start) return;
  const through = (await loadFrozen(svc))[store];
  const from = through && addDays(through, 1) > start ? addDays(through, 1) : start;
  const to = addDays(kstToday(), -1);
  if (from > to) return;

  const [current, rules] = await Promise.all([loadItems(svc, store), loadRules(svc)]);
  const days = daysToFreeze(current, store, from, to, rules.closed);
  // 체크만 하고 제출하지 않은 날 — 행은 있고 목록이 비어 있다
  const { data: runs, error } = await svc.from('checklist_runs').select('id, work_date, shift_type').eq('store', store).gte('work_date', from).lte('work_date', to).is('items_snapshot', null);
  if (error) throw new Error(error.message);
  for (const r of runs ?? []) {
    const items = days.find((d) => d.date === r.work_date && d.shiftType === r.shift_type)?.items ?? [];
    const { error: upErr } = await svc.from('checklist_runs').update({ items_snapshot: items }).eq('id', r.id).is('items_snapshot', null);
    if (upErr) throw new Error(upErr.message);
  }
  if (days.length) {
    // 아무도 열지 않은 날 — 행을 만든다. 이미 있는 행은 건드리지 않는다
    const { error: inErr } = await svc.from('checklist_runs').upsert(
      days.map((d) => ({ store, work_date: d.date, shift_type: d.shiftType, items_snapshot: d.items })),
      { onConflict: 'store,work_date,shift_type', ignoreDuplicates: true },
    );
    if (inErr) throw new Error(inErr.message);
  }
  const { error: mErr } = await svc.from('checklist_freeze').upsert({ store, frozen_through: to, updated_at: new Date().toISOString() }, { onConflict: 'store' });
  if (mErr) throw new Error(mErr.message);
}

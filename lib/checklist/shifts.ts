import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoreId } from '@/lib/types';
import type { ChecklistShift } from './types';

// 조(2026-12-11) — 지점별로 관리 담당이 직접 만든다. key 가 항목 · 기록의 shiftType 값이고 name 이 화면 이름.
// 지운 조도 행은 남는다(deleted) — 지난 기록의 이름을 보여 주려고. 목록 · 선택에는 지우지 않은 것만 쓴다.

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function loadShifts(svc: SupabaseClient, store?: StoreId, opts: { withDeleted?: boolean } = {}): Promise<ChecklistShift[]> {
  let q = svc.from('checklist_shifts').select('store, key, name, crew_rule, sort_order, deleted_at').order('sort_order').order('created_at');
  if (store) q = q.eq('store', store);
  if (!opts.withDeleted) q = q.is('deleted_at', null);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({ store: r.store, key: r.key, name: r.name, rule: r.crew_rule, sortOrder: r.sort_order, deleted: !!r.deleted_at }));
}

/** 조 이름 — 못 찾으면 빈 글자 */
export const shiftNameOf = (shifts: ChecklistShift[], store: StoreId, key: string): string => shifts.find((s) => s.store === store && s.key === key)?.name ?? '';

/** 새 조의 key — 겹치지 않는 짧은 글자 */
export const newShiftKey = (): string => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

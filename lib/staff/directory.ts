import type { SupabaseClient } from '@supabase/supabase-js';
import type { StaffNameRow } from '@/lib/staff/names';
import type { StoreId } from '@/lib/types';

// 직원 명부(finance.schedule_staff) 와 계정(finance.profiles) 연결 — 명부가 재직·이름의 정본.
// 계정은 필요한 사람만 있다. 교육 기록 등이 계정에 묶여 있어 퇴사해도 계정 행은 지우지 않는다.

const BAN_FOREVER = '876000h'; // 100년 — Supabase 는 '영구' 값이 없다

export async function staffNameRows(svc: SupabaseClient): Promise<StaffNameRow[]> {
  const { data, error } = await svc.from('schedule_staff').select('name, active, roles');
  if (error) throw new Error(error.message);
  return (data ?? []) as StaffNameRow[];
}

/** 이메일 → 명부 이름. 명부에 연결되지 않은 계정은 빠진다. 안내 문구용이라 조회에 실패해도 throw 하지 않는다. */
export async function staffNamesByEmail(svc: SupabaseClient, emails: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const [users, staff] = await Promise.all([
    svc.auth.admin.listUsers({ perPage: 200 }),
    svc.from('schedule_staff').select('name, user_id').not('user_id', 'is', null),
  ]);
  if (users.error || staff.error) {
    console.error('담당자 이름 조회 실패:', users.error?.message ?? staff.error?.message);
    return out;
  }
  const nameOf = new Map((staff.data as { name: string; user_id: string }[]).map((r) => [r.user_id, r.name]));
  for (const email of emails) {
    const u = users.data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    const name = u && nameOf.get(u.id);
    if (name) out.set(email, name);
  }
  return out;
}

/** 드롭다운용 재직자 이름. */
export const activeNames = (rows: StaffNameRow[]) =>
  rows
    .filter((r) => r.active)
    .map((r) => r.name)
    .sort((a, b) => a.localeCompare(b, 'ko'));

// 추출 평가 · 레시피 보드의 이름 선택지는 lib/garden/brewers.ts — 설정에서 따로 고른다(스케줄 역할 '커피'와 분리, 2026-11-26)

/** 계정을 명부에 연결 — 같은 이름이 있으면 연결, 없으면 create 일 때 새로 만든다. 승인·등록을 막지 않게 실패는 로그만. */
export async function ensureStaffLink(
  svc: SupabaseClient,
  a: { userId: string; name: string; store: StoreId | undefined; stores?: StoreId[]; create?: boolean }, // stores = 승인자가 고른 근무 지점(명부에도 적는다)
): Promise<void> {
  const { data: linked } = await svc.from('schedule_staff').select('id').eq('user_id', a.userId).maybeSingle();
  if (linked) return;
  const { data: row } = await svc.from('schedule_staff').select('id, user_id').eq('name', a.name).maybeSingle();
  if (row?.user_id) return; // 같은 이름이 다른 계정에 연결돼 있음 — 임의로 옮기지 않는다
  const { error } = row
    ? await svc.from('schedule_staff').update({ user_id: a.userId, active: true, ...(a.stores?.length && a.store ? { home_store: a.store, stores: a.stores } : {}) }).eq('id', row.id)
    : a.create !== false && a.store
      ? await svc.from('schedule_staff').insert({ name: a.name, home_store: a.store, stores: a.stores?.length ? a.stores : [a.store], user_id: a.userId })
      : { error: null };
  if (error) console.error('직원 명부 연결 실패:', a.name, error.message);
}

/** 계정 쪽에서 이름을 바꿨을 때 명부도 맞춘다. */
export async function syncStaffName(svc: SupabaseClient, userId: string, name: string): Promise<void> {
  const { error } = await svc.from('schedule_staff').update({ name }).eq('user_id', userId);
  if (error) console.error('직원 명부 이름 반영 실패:', name, error.message);
}

/** 퇴사/복귀에 맞춰 계정을 잠그거나 연다. 가입 대기 계정은 건드리지 않는다. 실패하면 throw — 재직 표시만 바뀌는 일이 없게. */
export async function setAccountLeft(svc: SupabaseClient, userId: string, left: boolean): Promise<void> {
  const { data: p } = await svc.from('profiles').select('status').eq('user_id', userId).maybeSingle();
  if (p?.status === 'pending') return;
  const { error: banErr } = await svc.auth.admin.updateUserById(userId, { ban_duration: left ? BAN_FOREVER : 'none' });
  if (banErr) throw new Error(banErr.message);
  if (left) {
    const { error } = await svc.rpc('revoke_user_sessions', { uid: userId });
    if (error) throw new Error(error.message);
  }
  if (p) {
    const { error } = await svc.from('profiles').update({ status: left ? 'left' : 'active', updated_at: new Date().toISOString() }).eq('user_id', userId);
    if (error) throw new Error(error.message);
  }
}

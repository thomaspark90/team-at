import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { isOwner } from '@/lib/finance/access';
import { requireGardenTab } from '@/lib/access/guard';
import { STORES, type StoreId } from '@/lib/types';
import { cookies } from 'next/headers';
import { isDeviceFor } from './logic';
import { GRANT_COOKIE, readGrant, UNLOCK_MINUTES } from './manage-lock';

export { isDeviceFor };

// 체크리스트 권한 — 탭(checklist)이 있으면 자기 배정분, 운영진(대표 + schedule_editors)은 전체 열람·조 수정·항목 관리·대리 체크.
// 항목 관리는 운영진(전 지점) 또는 지점별 관리 담당(finance.checklist_managers, 2026-12-04 — 지정된 지점만).
// 공용 기기(finance.checklist_devices, 2026-12-11)는 그 지점 체크리스트를 쓰되, 체크·제출·제안마다 고른 근무자 이름으로 남긴다.
// 공용 기기에서는 설정이 잠겨 있다(2026-12-17) — 매니저 · 운영진의 4자리로 연 동안에만 그 지점을 관리한다(manage-lock.ts). 관리 담당 지정은 공용 기기에 통하지 않는다.
// 근무자와 로그인 계정은 명부의 연결 값(schedule_staff.user_id)으로만 잇는다. 이름으로 판정하지 않는다.
// RLS 는 정책 없이 닫혀 있어 모든 접근이 이 판정 뒤의 service role 로만 일어난다.

export interface ChecklistActor {
  userId: string;
  email: string;
  name: string;
  editor: boolean;
  canManageItems: boolean;
  manageStores: StoreId[]; // 항목을 관리할 수 있는 지점
  lockedStores: StoreId[]; // 공용 기기인데 아직 열지 않은 지점 — 4자리를 넣으면 manageStores 로 옮겨 간다
  unlockedUntil: number | null; // 공용 기기를 열어 둔 시각(ms)까지
  deviceStores: StoreId[]; // 이 계정이 공용 기기로 지정된 지점 — 이 지점에서는 근무자 이름을 골라야 기록된다
  trialStores: StoreId[]; // 시험 체크 명단에 든 지점 — 잠금 없이 체크 · 제출한다(trial.ts)
  staffId: number | null; // 명부에 연결되지 않았으면 null
  staff: { active: boolean; stores: StoreId[] } | null; // stores = 명부의 근무 지점
  stores: string[]; // 계정에 지정된 지점
  svc: SupabaseClient;
}

/** 공용 기기를 열어 둔 표식. 설정 화면을 쓰는 동안은 화면이 늘려 달라고 한다(manage-lock API) */
export const grantCookie = (value: string) => ({ name: GRANT_COOKIE, value, httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: UNLOCK_MINUTES * 60 });
async function liveGrant(userId: string) {
  const secret = process.env.SIMPLE_LOGIN_PEPPER;
  if (!secret) return null;
  try {
    return readGrant(secret, (await cookies()).get(GRANT_COOKIE)?.value, userId, Date.now());
  } catch {
    return null;
  }
}

export async function requireChecklistActor(): Promise<ChecklistActor | NextResponse> {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const denied = await requireGardenTab(session, user, 'checklist');
  if (denied) return denied;
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });

  const email = (user.email ?? '').toLowerCase();
  const [{ data: profile }, { data: editorRow }, { data: staff }, { data: managerRows }, { data: deviceRows }, { data: testerRows }] = await Promise.all([
    svc.from('profiles').select('display_name, stores').eq('user_id', user.id).maybeSingle(),
    svc.from('schedule_editors').select('email').eq('email', email).maybeSingle(),
    svc.from('schedule_staff').select('id, name, active, home_store, stores').eq('user_id', user.id).maybeSingle(),
    svc.from('checklist_managers').select('store').eq('email', email),
    svc.from('checklist_devices').select('store').eq('email', email),
    svc.from('checklist_testers').select('store').eq('email', email), // 표가 없거나 못 읽으면 시험 없음
  ]);
  const editor = isOwner(user.email) || !!editorRow;
  const assigned = new Set(((managerRows ?? []) as { store: string }[]).map((r) => r.store));
  const devices = new Set(((deviceRows ?? []) as { store: string }[]).map((r) => r.store));
  const deviceStores = STORES.map((s) => s.id).filter((id) => devices.has(id));
  const testers = new Set(((testerRows ?? []) as { store: string }[]).map((r) => r.store));
  const grant = deviceStores.length ? await liveGrant(user.id) : null;
  const open = grant && devices.has(grant.store) ? grant : null;
  const manageStores = deviceStores.length ? deviceStores.filter((id) => id === open?.store) : STORES.map((s) => s.id).filter((id) => editor || assigned.has(id));
  return {
    userId: user.id,
    email,
    name: (staff?.name as string | undefined) ?? (profile?.display_name as string | undefined) ?? email.split('@')[0],
    editor,
    canManageItems: manageStores.length > 0,
    manageStores,
    lockedStores: deviceStores.filter((id) => !manageStores.includes(id)),
    unlockedUntil: open?.until ?? null,
    deviceStores,
    trialStores: STORES.map((s) => s.id).filter((id) => testers.has(id)),
    staffId: staff ? Number(staff.id) : null,
    staff: staff ? { active: !!staff.active, stores: (Array.isArray(staff.stores) && staff.stores.length ? staff.stores : [staff.home_store]) as StoreId[] } : null,
    stores: (profile?.stores as string[] | null) ?? [],
    svc,
  };
}

/** 이 지점 항목을 고칠 수 있는가 */
export const canManageStore = (a: Pick<ChecklistActor, 'manageStores'>, store: unknown): boolean => a.manageStores.includes(store as StoreId);


/**
 * 기록에 남길 이름 — 개인 계정은 자기 이름, 공용 기기는 고른 근무자(그 지점 재직자만).
 * 공용 기기인데 고르지 않았거나 다른 지점 사람이면 문구를 돌려준다. 체크·제출은 openRun 이 고를 수 있는 사람인지 다시 보므로 지점을 따지지 않는다(anyStore) — 다른 지점에서 지원 온 사람도 체크한다.
 */
export async function recordedBy(
  a: Pick<ChecklistActor, 'deviceStores' | 'name' | 'svc'>,
  store: StoreId,
  pickedStaffId: unknown,
  opts: { anyStore?: boolean } = {},
): Promise<{ name: string; staffId: number | null } | { error: string }> {
  if (!isDeviceFor(a, store)) return { name: a.name, staffId: null };
  const id = Number(pickedStaffId);
  if (!Number.isInteger(id) || id <= 0) return { error: '체크하는 사람 이름을 먼저 골라 주세요.' };
  const { data } = await a.svc.from('schedule_staff').select('id, name, active, home_store, stores').eq('id', id).maybeSingle();
  const stores = data ? ((Array.isArray(data.stores) && data.stores.length ? data.stores : [data.home_store]) as string[]) : [];
  if (!data || !data.active || (!opts.anyStore && !stores.includes(store))) return { error: '이 지점 근무자만 고를 수 있습니다.' };
  return { name: String(data.name), staffId: Number(data.id) };
}

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });
export const forbid = (error = '권한이 없습니다.') => NextResponse.json({ error }, { status: 403 });
export const dbError = (e: { message: string }) => NextResponse.json({ error: e.message }, { status: 500 });

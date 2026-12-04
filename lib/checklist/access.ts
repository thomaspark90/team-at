import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { isOwner } from '@/lib/finance/access';
import { requireGardenTab } from '@/lib/access/guard';
import { STORES, type StoreId } from '@/lib/types';

// 체크리스트 권한 — 탭(checklist)이 있으면 자기 배정분, 운영진(대표 + schedule_editors)은 전체 열람·조 수정·항목 관리·대리 체크.
// 항목 관리는 운영진(전 지점) 또는 지점별 관리 담당(finance.checklist_managers, 2026-12-04 — 지정된 지점만).
// 근무자와 로그인 계정은 명부의 연결 값(schedule_staff.user_id)으로만 잇는다. 이름으로 판정하지 않는다.
// RLS 는 정책 없이 닫혀 있어 모든 접근이 이 판정 뒤의 service role 로만 일어난다.

export interface ChecklistActor {
  userId: string;
  name: string;
  editor: boolean;
  canManageItems: boolean;
  manageStores: StoreId[]; // 항목을 관리할 수 있는 지점
  staffId: number | null; // 명부에 연결되지 않았으면 null
  staff: { active: boolean; stores: StoreId[] } | null; // stores = 명부의 근무 지점
  stores: string[]; // 계정에 지정된 지점
  svc: SupabaseClient;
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
  const [{ data: profile }, { data: editorRow }, { data: staff }, { data: managerRows }] = await Promise.all([
    svc.from('profiles').select('display_name, stores').eq('user_id', user.id).maybeSingle(),
    svc.from('schedule_editors').select('email').eq('email', email).maybeSingle(),
    svc.from('schedule_staff').select('id, name, active, home_store, stores').eq('user_id', user.id).maybeSingle(),
    svc.from('checklist_managers').select('store').eq('email', email),
  ]);
  const editor = isOwner(user.email) || !!editorRow;
  const assigned = new Set(((managerRows ?? []) as { store: string }[]).map((r) => r.store));
  const manageStores = STORES.map((s) => s.id).filter((id) => editor || assigned.has(id));
  return {
    userId: user.id,
    name: (staff?.name as string | undefined) ?? (profile?.display_name as string | undefined) ?? email.split('@')[0],
    editor,
    canManageItems: manageStores.length > 0,
    manageStores,
    staffId: staff ? Number(staff.id) : null,
    staff: staff ? { active: !!staff.active, stores: (Array.isArray(staff.stores) && staff.stores.length ? staff.stores : [staff.home_store]) as StoreId[] } : null,
    stores: (profile?.stores as string[] | null) ?? [],
    svc,
  };
}

/** 이 지점 항목을 고칠 수 있는가 */
export const canManageStore = (a: Pick<ChecklistActor, 'manageStores'>, store: unknown): boolean => a.manageStores.includes(store as StoreId);

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });
export const forbid = (error = '권한이 없습니다.') => NextResponse.json({ error }, { status: 403 });
export const dbError = (e: { message: string }) => NextResponse.json({ error: e.message }, { status: 500 });

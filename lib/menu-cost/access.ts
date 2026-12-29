import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { requireGardenTab } from '@/lib/access/guard';

// 메뉴 원가 권한 — 가든 탭 `menucost` 가 켜진 계정만. 보기와 편집을 한 권한으로 준다(2026-12-22 대표 결정).
// 재료 구매가가 보이는 화면이라 간편 계정 기본 탭에는 넣지 않는다.
// RLS 는 정책 없이 닫혀 있어 모든 접근이 이 판정 뒤의 service role 로만 일어난다.

export const MENU_COST_TAB = 'menucost';

export interface MenuCostActor {
  userId: string;
  name: string;
  svc: SupabaseClient;
}

export async function requireMenuCostActor(): Promise<MenuCostActor | NextResponse> {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const denied = await requireGardenTab(session, user, MENU_COST_TAB);
  if (denied) return denied;
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  const { data: profile } = await svc.from('profiles').select('display_name').eq('user_id', user.id).maybeSingle();
  return {
    userId: user.id,
    name: (profile?.display_name as string | undefined) ?? (user.email ?? '').split('@')[0],
    svc,
  };
}

export const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 });
export const dbError = (e: { message: string }) => NextResponse.json({ error: e.message }, { status: 500 });
export const readBody = async (req: Request) => (await req.json().catch(() => null)) as Record<string, unknown> | null;
export const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

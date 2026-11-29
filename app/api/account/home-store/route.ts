import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { STORES, type StoreId } from '@/lib/types';

// 내 근무 지점 — 직원 명부(finance.profiles.stores)에 지점이 하나만 배정된 계정이면 그 지점, 아니면 null.
// 필터커피 라인업 · 장부 · 발주 화면이 처음 열릴 때 이 지점으로 맞춘다(2026-11-29 대표 지시:
// 판교점 직원이 양재천 화면에서 잘못 조작하는 일 방지). 대표 · 두 지점 겸직 · 프로필 없는 계정은 null — 기기에 남은 선택을 그대로 쓴다.
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const svc = serviceClient();
  if (!svc) return NextResponse.json({ store: null });
  const { data } = await svc.from('profiles').select('stores').eq('user_id', user.id).maybeSingle();
  const valid = new Set<string>(STORES.map((s) => s.id));
  const stores = (Array.isArray(data?.stores) ? (data.stores as string[]) : []).filter((s) => valid.has(s)) as StoreId[];
  return NextResponse.json({ store: stores.length === 1 ? stores[0] : null });
}

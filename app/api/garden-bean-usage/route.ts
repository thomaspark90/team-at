import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { requireGardenTab } from '@/lib/access/guard';
import { fetchItemRows } from '@/lib/garden/menu-sales';
import { computeBeanUsage, BEAN_USAGE_WINDOW_DAYS } from '@/lib/garden/bean-usage';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 원두 일 사용량(발주 참고) — 작업 보드 날씨 줄 아래 스트립이 읽는다. 산식은 lib/garden/bean-usage.
// 2026-12-08 대표 지시: 태블릿·스탭 계정에도 보이게 — 탭 권한(홈=dashboard)을 통과하면 service role 로 읽어
// 원두별 kg 집계만 돌려준다(매출액·메뉴별 행은 응답에 없음). dashboard_pos_items 는 재무 역할 RLS 라 사용자 세션으론 빈 배열.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const denied = await requireGardenTab(supabase, user, ['dashboard', 'pricing', 'weather']);
  if (denied) return denied;

  // 마지막 판매일이 오늘보다 뒤처질 수 있어 창(28일)의 두 배를 읽고 계산 모듈이 잘라 쓴다.
  const since = new Date(Date.now() - BEAN_USAGE_WINDOW_DAYS * 2 * 86_400_000).toISOString().slice(0, 10);
  const admin = serviceClient();
  if (!admin) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  try {
    const rows = await fetchItemRows(admin, { brand: 'garden', since, table: 'pos_items' });
    return NextResponse.json({ stores: computeBeanUsage(rows) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '조회 실패' }, { status: 500 });
  }
}

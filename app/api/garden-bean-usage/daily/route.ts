import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { requireGardenTab } from '@/lib/access/guard';
import { fetchItemRows } from '@/lib/garden/menu-sales';
import { BEAN_DAILY_WINDOWS, computeBeanDaily, type BeanDailyWindow } from '@/lib/garden/bean-usage-daily';
import { fetchWeatherRange } from '@/lib/garden/weather-history';

export const runtime = 'nodejs';
export const maxDuration = 30;

// 원두 사용량 일별(/garden/bean-usage) — ?days=14|30. 홈 스트립(/api/garden-bean-usage)과 같은 권한 규칙:
// 홈 탭(dashboard)을 통과하면 service role 로 pos_items 를 읽고 원두별 kg 만 돌려준다(매출액·메뉴 행 없음).
export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const denied = await requireGardenTab(supabase, user, ['dashboard', 'pricing', 'weather']);
  if (denied) return denied;

  const n = Number(new URL(req.url).searchParams.get('days'));
  const windowDays: BeanDailyWindow = (BEAN_DAILY_WINDOWS as readonly number[]).includes(n) ? (n as BeanDailyWindow) : 14;

  const admin = serviceClient();
  if (!admin) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  // 업로드 지연을 감안해 창의 세 배를 읽고, 계산 모듈이 지점별 마지막 판매일 기준으로 자른다.
  const since = new Date(Date.now() - windowDays * 3 * 86_400_000).toISOString().slice(0, 10);
  try {
    const rows = await fetchItemRows(admin, { brand: 'garden', since, table: 'pos_items' });
    const first = computeBeanDaily(rows, new Map(), windowDays);
    if (first.length === 0) return NextResponse.json({ stores: [] });
    const from = first.reduce((m, s) => (s.from < m ? s.from : m), first[0].from);
    const to = first.reduce((m, s) => (s.to > m ? s.to : m), first[0].to);
    const weather = await fetchWeatherRange(from, to);
    return NextResponse.json({ stores: computeBeanDaily(rows, weather, windowDays) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '조회 실패' }, { status: 500 });
  }
}

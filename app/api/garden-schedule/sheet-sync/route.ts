import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { serviceClient } from '@/lib/supabase/service';
import { runSheetSync } from '@/lib/schedule/sheet-sync/run-all';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 근무표 시트 → 앱 계획 동기화(2026-12-29 대표 지시). 맥미니 launchd 가 하루 한 번 호출한다(scripts/schedule-sheet-sync).
// 인증: x-schedule-sync-token(SCHEDULE_SYNC_TOKEN). 세션 없음 — middleware PUBLIC_API.
// POST ?dry=1 이면 아무것도 쓰지 않고 바뀔 내용만 돌려준다.
// 실행 자체는 lib/schedule/sheet-sync/run-all — 홈의 「스프레드시트 새로고침」 버튼(/api/garden-schedule/sheet-refresh)과 같이 쓴다.

const tokenOk = (given: string | null) => {
  const want = process.env.SCHEDULE_SYNC_TOKEN;
  if (!want || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function POST(req: Request) {
  if (!tokenOk(req.headers.get('x-schedule-sync-token'))) return NextResponse.json({ error: '인증 실패' }, { status: 401 });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: 'SUPABASE_SERVICE_ROLE_KEY 설정 필요' }, { status: 500 });
  const dryRun = new URL(req.url).searchParams.get('dry') === '1';
  try {
    return NextResponse.json(await runSheetSync(svc, { dryRun }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { runChecklistAlerts } from '@/lib/checklist/alert-run';
import { serviceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 체크리스트 기한 · 미제출 알림 크론(10분마다, KST 08:00~23:50, vercel.json crons). 인증은 CRON_SECRET Bearer.
// ?dry=1 이면 보낼 내용만 돌려준다.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: '인증 실패' }, { status: 401 });
  }
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  try {
    const alerts = await runChecklistAlerts(svc, { dry: new URL(req.url).searchParams.get('dry') === '1' });
    return NextResponse.json({ ok: true, alerts });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

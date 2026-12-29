import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { serviceClient } from '@/lib/supabase/service';
import { sendPushToUsers } from '@/lib/notify';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { kstToday } from '@/lib/teaching/kst';
import { isStore } from '@/lib/schedule/access';
import { summaryLine, syncStore, type StoreSyncResult } from '@/lib/schedule/sheet-sync/run';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 근무표 시트 → 앱 계획 동기화(2026-12-29 대표 지시). 맥미니 launchd 가 하루 한 번 호출한다(scripts/schedule-sheet-sync).
// 인증: x-schedule-sync-token(SCHEDULE_SYNC_TOKEN). 세션 없음 — middleware PUBLIC_API.
// POST ?dry=1 이면 아무것도 쓰지 않고 바뀔 내용만 돌려준다.
// 지점별 시트는 finance.schedule_sheet_sources. 결과는 finance.schedule_sheet_sync_runs 에 남기고,
// 바뀐 칸이나 확인할 것이 있으면 운영진 + 대표에게 푸시.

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

  const { data: sources, error } = await svc.from('schedule_sheet_sources').select('store, spreadsheet_id').eq('enabled', true);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const today = kstToday();
  const results: StoreSyncResult[] = [];
  for (const s of sources ?? []) {
    if (!isStore(s.store)) continue;
    // 지점을 차례로 — 두 지점을 오가는 사람의 명부 추가가 겹치지 않게
    results.push(await syncStore(svc, s.store, s.spreadsheet_id as string, today, { dryRun }));
  }
  const lines = results.map(summaryLine).filter((l): l is string => !!l);

  if (!dryRun) {
    await svc.from('schedule_sheet_sync_runs').insert(results.map((r) => ({ store: r.store, ok: r.ok, summary: summaryLine(r) ?? '변경 없음', detail: r })));
    if (lines.length) {
      const { data: editors } = await svc.from('schedule_editors').select('email');
      const emails = Array.from(new Set([OWNER_EMAIL, ...(editors ?? []).map((e) => e.email as string)].map((e) => e.toLowerCase())));
      const { data: subs } = await svc.from('push_subscriptions').select('user_id').in('email', emails);
      const ids = Array.from(new Set((subs ?? []).map((r) => r.user_id as string | null).filter((v): v is string => !!v)));
      await sendPushToUsers(svc, ids, { title: '근무표 시트 동기화', body: lines.join('\n'), url: '/garden/schedule' });
    }
  }
  return NextResponse.json({ ok: results.every((r) => r.ok), dryRun, today, summary: lines, results });
}

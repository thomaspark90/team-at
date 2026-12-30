import type { SupabaseClient } from '@supabase/supabase-js';
import { sendPushToUsers } from '@/lib/notify';
import { OWNER_EMAIL } from '@/lib/finance/access';
import { kstToday } from '@/lib/teaching/kst';
import { isStore } from '@/lib/schedule/access';
import { summaryLine, syncStore, type StoreSyncResult } from './run';

// 연결된 지점 시트를 모두 읽어 반영하는 한 번의 실행 — 하루 한 번 도는 launchd 호출(/api/garden-schedule/sheet-sync)과
// 홈의 「스프레드시트 새로고침」 버튼(/api/garden-schedule/sheet-refresh)이 같이 쓴다.
// 결과는 finance.schedule_sheet_sync_runs 에 남기고, 바뀐 칸이나 확인할 것이 있으면 운영진 + 대표에게 푸시.

export interface SheetSyncRun {
  ok: boolean;
  dryRun: boolean;
  today: string;
  summary: string[]; // 바뀐 것 · 확인할 것이 있는 지점만
  results: StoreSyncResult[];
}

export async function runSheetSync(
  svc: SupabaseClient,
  opts: { dryRun?: boolean; skipPushEmail?: string } = {}, // skipPushEmail — 버튼을 누른 사람(결과를 화면에서 바로 본다)
): Promise<SheetSyncRun> {
  const dryRun = !!opts.dryRun;
  const { data: sources, error } = await svc.from('schedule_sheet_sources').select('store, spreadsheet_id').eq('enabled', true);
  if (error) throw new Error(error.message);

  const today = kstToday();
  const results: StoreSyncResult[] = [];
  for (const s of sources ?? []) {
    if (!isStore(s.store)) continue;
    // 지점을 차례로 — 두 지점을 오가는 사람의 명부 추가가 겹치지 않게
    results.push(await syncStore(svc, s.store, s.spreadsheet_id as string, today, { dryRun }));
  }
  const lines = results.map(summaryLine).filter((l): l is string => !!l);

  if (!dryRun && results.length) {
    await svc.from('schedule_sheet_sync_runs').insert(results.map((r) => ({ store: r.store, ok: r.ok, summary: summaryLine(r) ?? '변경 없음', detail: r })));
    if (lines.length) {
      const { data: editors } = await svc.from('schedule_editors').select('email');
      const skip = opts.skipPushEmail?.toLowerCase();
      const emails = Array.from(new Set([OWNER_EMAIL, ...(editors ?? []).map((e) => e.email as string)].map((e) => e.toLowerCase()))).filter((e) => e !== skip);
      const { data: subs } = emails.length ? await svc.from('push_subscriptions').select('user_id').in('email', emails) : { data: [] };
      const ids = Array.from(new Set((subs ?? []).map((r) => r.user_id as string | null).filter((v): v is string => !!v)));
      await sendPushToUsers(svc, ids, { title: '근무표 시트 동기화', body: lines.join('\n'), url: '/garden/schedule' });
    }
  }
  return { ok: results.every((r) => r.ok), dryRun, today, summary: lines, results };
}

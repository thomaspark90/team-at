import { NextResponse } from 'next/server';
import { requireScheduleActor, type ScheduleActor } from '@/lib/schedule/access';
import { runSheetSync } from '@/lib/schedule/sheet-sync/run-all';
import { summaryLine } from '@/lib/schedule/sheet-sync/run';
import { STORES } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 홈 「업무」의 「스프레드시트 새로고침」 버튼(2026-12-30 대표 지시) — 근무표 시트를 고친 뒤 06:00 동기화를 기다리지 않고 바로 반영한다.
// 누를 수 있는 사람: 확정 담당(finance.schedule_confirmers) · 운영진 · 대표. 로그인 세션으로 판정한다(토큰 없음).
// 하는 일은 하루 한 번 도는 동기화와 같다(lib/schedule/sheet-sync/run-all) — 시트가 기준이라 앱에서 고친 계획은 시트 값으로 돌아간다.
// GET  : { canRefresh, ranAt, ok } — 버튼을 보일지와 마지막 반영 시각
// POST : 지금 반영하고 지점별 한 줄 결과를 돌려준다

async function allowed(a: ScheduleActor) {
  if (a.editor) return true;
  const { data } = await a.svc.from('schedule_confirmers').select('email').eq('email', a.email).maybeSingle();
  return !!data;
}

const storeLabel = (id: string) => STORES.find((s) => s.id === id)?.label ?? id;

export async function GET() {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  if (!(await allowed(a))) return NextResponse.json({ canRefresh: false, ranAt: null, ok: true });
  const { data: sources } = await a.svc.from('schedule_sheet_sources').select('store').eq('enabled', true);
  if (!sources?.length) return NextResponse.json({ canRefresh: false, ranAt: null, ok: true });
  const { data: run } = await a.svc.from('schedule_sheet_sync_runs').select('ran_at, ok').order('ran_at', { ascending: false }).limit(1).maybeSingle();
  return NextResponse.json({ canRefresh: true, ranAt: (run?.ran_at as string | undefined) ?? null, ok: run ? !!run.ok : true });
}

export async function POST() {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  if (!(await allowed(a))) return NextResponse.json({ error: '스프레드시트 새로고침 권한이 없습니다.' }, { status: 403 });
  try {
    const run = await runSheetSync(a.svc, { skipPushEmail: a.email });
    if (!run.results.length) return NextResponse.json({ error: '연결된 근무표 시트가 없습니다.' }, { status: 400 });
    return NextResponse.json({
      ok: run.ok,
      ranAt: new Date().toISOString(),
      lines: run.results.map((r) => summaryLine(r) ?? `${storeLabel(r.store)}: 변경 없음`),
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

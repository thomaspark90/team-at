import { NextResponse } from 'next/server';
import { isStore, requireScheduleActor, type ScheduleActor } from '@/lib/schedule/access';
import { runSheetSync } from '@/lib/schedule/sheet-sync/run-all';
import { summaryLine, syncStore } from '@/lib/schedule/sheet-sync/run';
import { diffInRange } from '@/lib/schedule/sheet-sync/diff';
import { kstToday } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

// 홈 「업무」의 「스프레드시트 새로고침」 버튼(2026-12-30 대표 지시) — 근무표 시트를 고친 뒤 06:00 동기화를 기다리지 않고 바로 반영한다.
// 누를 수 있는 사람: 확정 담당(finance.schedule_confirmers) · 운영진 · 대표. 로그인 세션으로 판정한다(토큰 없음).
// 하는 일은 하루 한 번 도는 동기화와 같다(lib/schedule/sheet-sync/run-all) — 시트가 기준이라 앱에서 고친 계획은 시트 값으로 돌아간다.
// GET  : { canRefresh, ranAt, ok } — 버튼을 보일지와 마지막 반영 시각
// GET ?store=&from=&to= : 공유하기 창의 확인 — 아무것도 쓰지 않고 그 지점 시트를 읽어, 그 기간에 앱과 다른 곳이 몇 개인지 돌려준다
//        { connected, ok, cells, leaves } — 시트를 연결하지 않은 지점은 connected=false, 시트를 읽지 못하면 ok=false
// POST : 지금 반영하고 지점별 한 줄 결과를 돌려준다

async function allowed(a: ScheduleActor) {
  if (a.editor) return true;
  const { data } = await a.svc.from('schedule_confirmers').select('email').eq('email', a.email).maybeSingle();
  return !!data;
}

const storeLabel = (id: string) => STORES.find((s) => s.id === id)?.label ?? id;
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

async function check(a: ScheduleActor, store: string, from: string | null, to: string | null) {
  if (!isStore(store) || !isDay(from) || !isDay(to)) return NextResponse.json({ error: '확인할 지점 · 기간이 올바르지 않습니다.' }, { status: 400 });
  const { data: src } = await a.svc.from('schedule_sheet_sources').select('spreadsheet_id').eq('store', store).eq('enabled', true).maybeSingle();
  if (!src) return NextResponse.json({ connected: false, ok: true, cells: 0, leaves: 0 });
  const r = await syncStore(a.svc, store, src.spreadsheet_id as string, kstToday(), { dryRun: true });
  return NextResponse.json({ connected: true, ok: r.ok, ...diffInRange(r, from, to) });
}

export async function GET(req: Request) {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  if (!(await allowed(a))) return NextResponse.json({ canRefresh: false, ranAt: null, ok: true });
  const q = new URL(req.url).searchParams;
  if (q.has('store')) return check(a, q.get('store')!, q.get('from'), q.get('to'));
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

import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { loadRules } from '@/lib/checklist/hours';
import { isStore } from '@/lib/schedule/access';
import { isHm } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// 체크 마감 시각(2026-12-11) — 지점 · 요일별. 그 지점 관리 담당 또는 운영진이 고친다.
// PUT { store, weekday(0=일…6=토), time: 'HH:MM' | null } — null 이면 직접 정한 값을 지워 운영시간(마감 종료 30분 뒤)을 따른다. 그 지점의 { deadlines, manual } 을 돌려준다.
export async function PUT(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const weekday = Number(b?.weekday);
  if (!isStore(b?.store) || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return badRequest('요청이 올바르지 않습니다.');
  if (!canManageStore(a, b.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  const time = b?.time;
  if (time !== null && !isHm(time)) return badRequest('시각은 19:00 처럼 적어 주세요.');
  const { error } =
    time === null
      ? await a.svc.from('checklist_deadlines').delete().eq('store', b.store).eq('weekday', weekday)
      : await a.svc
          .from('checklist_deadlines')
          .upsert({ store: b.store, weekday, close_time: time, updated_by_name: a.name, updated_at: new Date().toISOString() }, { onConflict: 'store,weekday' });
  if (error) return dbError(error);
  try {
    const r = await loadRules(a.svc);
    const store = b.store as 'pangyo' | 'yangjae';
    return NextResponse.json({ deadlines: r.deadlines[store], manual: r.manual[store] });
  } catch (e) {
    return dbError(e as Error);
  }
}

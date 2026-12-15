import { NextResponse } from 'next/server';
import { badRequest, canManageStore, dbError, forbid, requireChecklistActor } from '@/lib/checklist/access';
import { freezePast } from '@/lib/checklist/freeze';
import { loadRules, parseHours } from '@/lib/checklist/hours';
import { isStore } from '@/lib/schedule/access';
import type { StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 운영시간(2026-12-15) — GET ?store= : 누구나(조 편성이 휴무를 본다)
// PUT { store, weekdays: 0~6[], closed } 또는 { store, weekdays, prep, open, close, wrap } — 그 지점 관리 담당 · 운영진. 고른 요일에 같은 값을 넣는다.
// 둘 다 그 지점의 { hours, closed, deadlines, manual, canEdit } 를 돌려준다. 편집 화면은 가든 설정(2026-12-15 이전).

type Actor = Exclude<Awaited<ReturnType<typeof requireChecklistActor>>, NextResponse>;
const reply = async (a: Actor, store: StoreId) => {
  const r = await loadRules(a.svc);
  return NextResponse.json({ hours: r.hours[store], closed: r.closed[store], deadlines: r.deadlines[store], manual: r.manual[store], canEdit: canManageStore(a, store) });
};

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const store = new URL(req.url).searchParams.get('store');
  if (!isStore(store)) return badRequest('지점이 올바르지 않습니다.');
  try {
    return await reply(a, store);
  } catch (e) {
    return dbError(e as Error);
  }
}

export async function PUT(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  const weekdays: number[] = Array.isArray(b?.weekdays) ? Array.from(new Set(b.weekdays as number[])) : [];
  if (!isStore(b?.store) || !weekdays.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) return badRequest('요청이 올바르지 않습니다.');
  if (weekdays.length === 0) return badRequest('요일을 골라 주세요.');
  if (!canManageStore(a, b.store)) return forbid('이 지점의 체크리스트 관리 담당이 아닙니다.');
  const h = parseHours(b);
  if (typeof h === 'string') return badRequest(h);
  try {
    await freezePast(a.svc, b.store); // 휴무를 바꿔도 지난 날 기록은 그대로
    const updated_at = new Date().toISOString();
    const { error } = await a.svc.from('store_hours').upsert(
      weekdays.map((weekday) => ({ store: b.store, weekday, closed: h.closed, prep_time: h.prep, open_time: h.open, close_time: h.close, wrap_time: h.wrap, updated_by_name: a.name, updated_at })),
      { onConflict: 'store,weekday' },
    );
    if (error) return dbError(error);
    return await reply(a, b.store);
  } catch (e) {
    return dbError(e as Error);
  }
}

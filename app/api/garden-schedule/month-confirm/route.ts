import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleActor, type ScheduleActor } from '@/lib/schedule/access';
import { EMPTY_MONTH_CONFIRM, isMonth, monthOfWeek, nextMonth, pendingWeeks, targetMonth, weeksOfMonth, MONTHS_AHEAD, type MonthConfirmItem } from '@/lib/schedule/month-confirm';
import { notifyMonthConfirmed } from '@/lib/schedule/confirm-notify';
import { setWeekPublished } from '@/lib/schedule/publish';
import { addDays, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';

export const runtime = 'nodejs';

// 달 단위 스케줄 확정 — 규칙은 lib/schedule/month-confirm.
// GET  : 홈 「업무」에 올릴 줄. 확정 담당에게는 지점마다 다음 확정할 달, 그 밖의 운영진 · 대표에게는 초안 확정된(검토 대기) 달만.
// POST : { store, month, action: 'draft' | 'confirm' } — draft 는 확정 담당 · 운영진, confirm 은 운영진 · 대표.

async function confirmerRow(a: ScheduleActor) {
  const { data } = await a.svc.from('schedule_confirmers').select('focus_home').eq('email', a.email).maybeSingle();
  return data as { focus_home: boolean } | null;
}

/** 지점별 배포된 주(이번 달 ~ 앞으로 볼 달까지) */
async function publishedWeeks(a: ScheduleActor, today: string) {
  const from = weeksOfMonth(today.slice(0, 7))[0];
  const to = addDays(weeksOfMonth(nextMonth(today.slice(0, 7), MONTHS_AHEAD)).slice(-1)[0], 6);
  const { data, error } = await a.svc.from('schedule_weeks').select('store, week_start').eq('status', 'published').gte('week_start', from).lte('week_start', to);
  if (error) throw new Error(error.message);
  const by = new Map<string, Set<string>>(STORES.map((s) => [s.id, new Set<string>()]));
  for (const w of data ?? []) by.get(w.store as string)?.add(w.week_start as string);
  return by;
}

const countShifts = async (a: ScheduleActor, store: StoreId, weeks: string[]) => {
  if (!weeks.length) return 0;
  const { count, error } = await a.svc
    .from('schedule_shifts')
    .select('id', { count: 'exact', head: true })
    .eq('store', store)
    .eq('kind', 'plan')
    .eq('is_off', false)
    .gte('work_date', weeks[0])
    .lte('work_date', addDays(weeks[weeks.length - 1], 6));
  if (error) throw new Error(error.message);
  return count ?? 0;
};

export async function GET() {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  try {
    const confirmer = await confirmerRow(a);
    if (!confirmer && !a.editor) return NextResponse.json(EMPTY_MONTH_CONFIRM);
    const today = kstToday();
    const published = await publishedWeeks(a, today);
    const targets = STORES.flatMap((s) => {
      const month = targetMonth(published.get(s.id)!, today);
      return month ? [{ store: s.id, month, weeks: pendingWeeks(month, published.get(s.id)!, today) }] : [];
    });
    const { data: rows, error } = targets.length
      ? await a.svc.from('schedule_month_confirms').select('store, month, status, drafted_at, drafted_by').eq('status', 'draft').in('month', targets.map((t) => t.month))
      : { data: [], error: null };
    if (error) throw new Error(error.message);
    const emails = Array.from(new Set((rows ?? []).map((r) => r.drafted_by as string | null).filter(Boolean))) as string[];
    const names = new Map<string, string>();
    if (emails.length) {
      const { data: users } = await a.svc.auth.admin.listUsers({ page: 1, perPage: 500 });
      const ids = new Map((users?.users ?? []).filter((u) => u.email && emails.includes(u.email.toLowerCase())).map((u) => [u.id, u.email!.toLowerCase()]));
      const { data: staff } = ids.size ? await a.svc.from('schedule_staff').select('user_id, name').in('user_id', Array.from(ids.keys())) : { data: [] };
      for (const s of staff ?? []) names.set(ids.get(s.user_id as string)!, s.name as string);
    }
    const items: MonthConfirmItem[] = [];
    for (const t of targets) {
      const draft = (rows ?? []).find((r) => r.store === t.store && r.month === t.month);
      if (!confirmer && !draft) continue; // 확정 담당이 아닌 운영진에게는 검토 대기만
      items.push({
        store: t.store,
        month: t.month,
        status: draft ? 'draft' : 'open',
        draftedAt: (draft?.drafted_at as string | null) ?? null,
        draftedBy: draft?.drafted_by ? (names.get(draft.drafted_by as string) ?? (draft.drafted_by as string).split('@')[0]) : null,
        weeks: t.weeks,
        shiftCount: await countShifts(a, t.store, t.weeks),
      });
    }
    return NextResponse.json({ confirmer: !!confirmer, editor: a.editor, focusHome: !!confirmer?.focus_home, items });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isStore(b?.store)) return badRequest('지점을 선택하세요.');
  if (!isMonth(b?.month)) return badRequest('달이 올바르지 않습니다.');
  const action = b?.action;
  if (action !== 'draft' && action !== 'confirm') return badRequest('동작이 올바르지 않습니다.');
  const store: StoreId = b.store;
  const month: string = b.month;
  try {
    const confirmer = await confirmerRow(a);
    if (action === 'draft' ? !confirmer && !a.editor : !a.editor) return NextResponse.json({ error: '스케줄 확정 권한이 없습니다.' }, { status: 403 });
    const today = kstToday();
    const published = (await publishedWeeks(a, today)).get(store)!;
    const weeks = pendingWeeks(month, published, today);
    if (!weeks.length || weeks.some((w) => monthOfWeek(w) !== month)) return badRequest('이미 모두 배포된 달입니다.');
    if (!(await countShifts(a, store, weeks))) return badRequest('아직 적힌 근무가 없습니다. 근무표를 먼저 작성해 주세요.');
    const now = new Date().toISOString();
    if (action === 'draft') {
      const { error } = await a.svc.from('schedule_month_confirms').upsert({ store, month, status: 'draft', drafted_at: now, drafted_by: a.email, confirmed_at: null, confirmed_by: null }, { onConflict: 'store,month' });
      if (error) return dbError(error);
      return NextResponse.json({ ok: true });
    }
    for (const w of weeks) {
      const error = await setWeekPublished(a.svc, store, w, true, a.email);
      if (error) return dbError(error);
    }
    const { data: cur } = await a.svc.from('schedule_month_confirms').select('drafted_at, drafted_by').eq('store', store).eq('month', month).maybeSingle();
    const { error } = await a.svc
      .from('schedule_month_confirms')
      .upsert({ store, month, status: 'confirmed', drafted_at: cur?.drafted_at ?? null, drafted_by: cur?.drafted_by ?? null, confirmed_at: now, confirmed_by: a.email }, { onConflict: 'store,month' });
    if (error) return dbError(error);
    await notifyMonthConfirmed(a.svc, { store, month, weeks, byEmail: a.email });
    return NextResponse.json({ ok: true, weeks });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

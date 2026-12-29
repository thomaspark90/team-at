import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleActor, requireScheduleEditor, type ScheduleActor } from '@/lib/schedule/access';
import { ADJUST_KINDS, ADJUST_LABEL, adjustedShift, canStaffRecord, changeText, fmtDuration, recordableDates, type AdjustKind } from '@/lib/schedule/adjust';
import { baseOf, loadDay, notifyStaff, toAdjustment, writeActual } from '@/lib/schedule/adjust-server';
import { fmtClockSegment } from '@/lib/schedule/time';
import type { Segment } from '@/lib/schedule/types';
import { addDays, isYmd, kstToday } from '@/lib/teaching/kst';
import { STORES } from '@/lib/types';

export const runtime = 'nodejs';

// 근무 변동(2026-12-29 대표 지시) — 규칙은 lib/schedule/adjust.ts
//  GET ?mine=1          : 로그인한 근무자 본인 — 남길 수 있는 날 · 그날 계획 · 이번 달 남긴 것
//  GET ?store&date      : 운영진 — 그날 근무 정리(근무자 · 변동 · 확인 대기 중인 지난 날 · 정리 끝 여부)
//  POST                 : 근무자 본인 = 추가근무 신청(확인 대기) / 운영진이 staffId 를 주면 대신 기록(바로 반영 · 본인 알림)
//  PATCH { id, action } : 운영진 — approve(그날 실제 근무로 반영) | reject(사유)
/* eslint-disable @typescript-eslint/no-explicit-any */
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const given = (b: any): Segment | null => (b?.start != null && b?.end != null ? { start: Number(b.start), end: Number(b.end) } : null);

async function myStaff(a: ScheduleActor) {
  const { data } = await a.svc.from('schedule_staff').select('id, name, stores, home_store').eq('user_id', a.userId).eq('active', true).maybeSingle();
  if (!data) return null;
  const stores = ((data.stores as string[] | null)?.length ? (data.stores as string[]) : [data.home_store as string]).filter(isStore);
  return { id: Number(data.id), name: data.name as string, stores };
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get('mine')) {
    const a = await requireScheduleActor();
    if (a instanceof NextResponse) return a;
    const me = await myStaff(a);
    if (!me) return NextResponse.json({ me: null });
    const today = kstToday();
    const dates = recordableDates(today);
    const from = `${addDays(today, -2).slice(0, 7)}-01`; // 이번 달 + 1 · 2일에는 지난달 말까지
    const [shifts, mine] = await Promise.all([
      a.svc.from('schedule_shifts').select('work_date, store, kind, start_min, end_min, is_off').eq('staff_id', me.id).in('work_date', dates),
      a.svc.from('schedule_adjustments').select('*').eq('staff_id', me.id).gte('work_date', from).order('work_date', { ascending: false }).order('id', { ascending: false }),
    ]);
    if (shifts.error ?? mine.error) return dbError((shifts.error ?? mine.error)!);
    const days = dates.map((date) => {
      const rows = (shifts.data ?? []).filter((r: any) => r.work_date === date && !r.is_off);
      // 바탕 = 실제 기록이 있으면 그것, 없으면 계획. 하루에 구간이 여럿이면 앱에서 받지 않는다
      const pick = (kind: string) => rows.filter((r: any) => r.kind === kind);
      const use = pick('actual').length ? pick('actual') : pick('plan');
      return { date, shifts: use.map((r: any) => ({ store: r.store, start: Number(r.start_min), end: Number(r.end_min) })) };
    });
    return NextResponse.json({ me, today, days, items: (mine.data ?? []).map(toAdjustment) });
  }

  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  // 확인 대기 전부(모든 지점 · 모든 날) — 홈 「업무」에서 바로 승인 · 반려한다(2026-12-29 대표 지시: 운영진은 마감 체크리스트를 거의 하지 않아 홈에서 끝내게)
  if (u.searchParams.get('pending')) {
    const [adj, staff] = await Promise.all([
      a.svc.from('schedule_adjustments').select('*').eq('status', 'pending').order('work_date').order('id'),
      a.svc.from('schedule_staff').select('id, name'),
    ]);
    if (adj.error ?? staff.error) return dbError((adj.error ?? staff.error)!);
    const items = (adj.data ?? []).map(toAdjustment);
    const nameOf = new Map((staff.data ?? []).map((s: any) => [Number(s.id), s.name as string]));
    const days = new Map<string, Awaited<ReturnType<typeof loadDay>>>();
    for (const k of Array.from(new Set(items.map((i) => `${i.store}|${i.date}`)))) {
      const [st, d] = k.split('|');
      const day = await loadDay(a.svc, st, d);
      if ('error' in day) return NextResponse.json({ error: day.error }, { status: 500 });
      days.set(k, day);
    }
    return NextResponse.json({
      items: items.map((i) => ({ ...i, name: nameOf.get(i.staffId) ?? String(i.staffId), base: baseOf((days.get(`${i.store}|${i.date}`) as Map<number, any>).get(i.staffId)) })),
    });
  }
  const store = u.searchParams.get('store');
  const date = u.searchParams.get('date');
  if (!isStore(store)) return badRequest('지점을 선택하세요.');
  if (!isYmd(date)) return badRequest('날짜가 올바르지 않습니다.');
  const [day, staff, adj, past, closed] = await Promise.all([
    loadDay(a.svc, store, date),
    a.svc.from('schedule_staff').select('id, name, stores, home_store, active').order('name'),
    a.svc.from('schedule_adjustments').select('*').eq('store', store).eq('work_date', date).order('id'),
    a.svc.from('schedule_adjustments').select('*').eq('store', store).eq('status', 'pending').neq('work_date', date).order('work_date'),
    a.svc.from('schedule_day_closes').select('closed_by, closed_at').eq('store', store).eq('work_date', date).maybeSingle(),
  ]);
  if ('error' in day) return NextResponse.json({ error: day.error }, { status: 500 });
  const failed = staff.error ?? adj.error ?? past.error ?? closed.error;
  if (failed) return dbError(failed);
  const items = (adj.data ?? []).map(toAdjustment);
  const pastItems = (past.data ?? []).map(toAdjustment);
  const nameOf = new Map((staff.data ?? []).map((s: any) => [Number(s.id), s.name as string]));
  const ids = Array.from(new Set([...Array.from(day.keys()), ...items.map((i) => i.staffId)]));
  const roster = ids
    .map((id) => ({ staffId: id, name: nameOf.get(id) ?? String(id), ...(day.get(id) ?? { plan: null, actual: null, off: false, split: false }), items: items.filter((i) => i.staffId === id) }))
    .sort((x, y) => (x.plan?.start ?? x.actual?.start ?? 1440) - (y.plan?.start ?? y.actual?.start ?? 1440) || x.name.localeCompare(y.name, 'ko'));
  // 대신 남길 때 고를 사람 — 이 지점 재직자
  const people = (staff.data ?? [])
    .filter((s: any) => s.active && ((s.stores as string[] | null)?.length ? (s.stores as string[]) : [s.home_store]).includes(store))
    .map((s: any) => ({ id: Number(s.id), name: s.name as string }));
  return NextResponse.json({
    store,
    date,
    today: kstToday(),
    closed: closed.data ? { by: closed.data.closed_by, at: closed.data.closed_at } : null,
    roster,
    people,
    past: pastItems.map((i) => ({ ...i, name: nameOf.get(i.staffId) ?? String(i.staffId) })),
  });
}

export async function POST(req: Request) {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  const date = b?.date;
  if (!isYmd(date)) return badRequest('날짜를 선택하세요.');
  const minutes = Number(b?.minutes ?? 0);
  const reason = text(b?.reason, 40);
  const note = text(b?.note, 200);
  const today = kstToday();
  if (date > today) return badRequest('앞날은 남길 수 없습니다.');

  // 운영진이 대신 기록 — 바로 반영
  if (b?.staffId != null) {
    if (!a.editor) return NextResponse.json({ error: '스케줄 작성 권한이 없습니다.' }, { status: 403 });
    const staffId = Number(b.staffId);
    const kind = b?.kind as AdjustKind;
    if (!Number.isInteger(staffId)) return badRequest('근무자를 선택하세요.');
    if (!isStore(b?.store)) return badRequest('지점을 선택하세요.');
    if (!ADJUST_KINDS.includes(kind)) return badRequest('종류가 올바르지 않습니다.');
    const day = await loadDay(a.svc, b.store, date);
    if ('error' in day) return NextResponse.json({ error: day.error }, { status: 500 });
    const cur = day.get(staffId);
    if (cur?.split) return badRequest('하루에 근무 구간이 여럿인 날은 근무표에서 직접 고쳐주세요.');
    const base = baseOf(cur);
    const r = adjustedShift(base, kind, minutes, given(b));
    if (typeof r === 'string') return badRequest(r);
    const failed = await writeActual(a.svc, { store: b.store, date, staffId, by: a.email }, r);
    if (failed) return NextResponse.json({ error: failed }, { status: 500 });
    const now = new Date().toISOString();
    const { data, error } = await a.svc
      .from('schedule_adjustments')
      .insert({ store: b.store, staff_id: staffId, work_date: date, kind, minutes: kind === 'off' ? 0 : base ? minutes : r.segment!.end - r.segment!.start, result_start: r.segment?.start ?? null, result_end: r.segment?.end ?? null, reason, note, status: 'approved', source: 'editor', requested_by: a.email, decided_by: a.email, decided_at: now })
      .select('*')
      .single();
    if (error) return dbError(error);
    await notifyStaff(a.svc, staffId, date, '근무 기록이 바뀌었어요', `운영진이 ${r.off ? '쉬었음으로' : `${fmtClockSegment(r.segment!)} 로`} 기록했어요 (${ADJUST_LABEL[kind]})`);
    return NextResponse.json({ ok: true, item: toAdjustment(data) });
  }

  // 근무자 본인 — 추가근무만, 근무한 날부터 2일 뒤까지
  const me = await myStaff(a);
  if (!me) return NextResponse.json({ error: '직원 명부에 계정이 이어져 있지 않습니다. 운영진에게 말해 주세요.' }, { status: 403 });
  if (!canStaffRecord(date, today)) return badRequest('직접 남길 수 있는 기간이 지났어요. 운영진에게 말해 주세요.');
  const { data: rows, error: sErr } = await a.svc.from('schedule_shifts').select('store, kind, start_min, end_min, is_off').eq('staff_id', me.id).eq('work_date', date);
  if (sErr) return dbError(sErr);
  const live = (rows ?? []).filter((r: any) => !r.is_off);
  const use = live.some((r: any) => r.kind === 'actual') ? live.filter((r: any) => r.kind === 'actual') : live.filter((r: any) => r.kind === 'plan');
  if (use.length > 1) return badRequest('하루에 근무 구간이 여럿인 날은 운영진에게 말해 주세요.');
  const base: Segment | null = use[0] ? { start: Number(use[0].start_min), end: Number(use[0].end_min) } : null;
  const store = use[0]?.store ?? (isStore(b?.store) && me.stores.includes(b.store) ? b.store : me.stores.length === 1 ? me.stores[0] : null);
  if (!isStore(store)) return badRequest('지점을 선택하세요.');
  const r = adjustedShift(base, 'overtime', minutes, given(b));
  if (typeof r === 'string') return badRequest(r);
  const { data: dup } = await a.svc.from('schedule_adjustments').select('id').eq('staff_id', me.id).eq('work_date', date).eq('status', 'pending').maybeSingle();
  if (dup) return NextResponse.json({ error: '이 날은 확인 대기 중인 기록이 이미 있습니다.' }, { status: 409 });
  const { data, error } = await a.svc
    .from('schedule_adjustments')
    .insert({ store, staff_id: me.id, work_date: date, kind: 'overtime', minutes: base ? minutes : r.segment!.end - r.segment!.start, result_start: r.segment!.start, result_end: r.segment!.end, reason, note, status: 'pending', source: 'staff', requested_by: a.email })
    .select('*')
    .single();
  if (error) return dbError(error);
  return NextResponse.json({ ok: true, item: toAdjustment(data) });
}

export async function PATCH(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  const id = Number(b?.id);
  if (!Number.isInteger(id)) return badRequest('기록을 선택하세요.');
  if (b?.action !== 'approve' && b?.action !== 'reject') return badRequest('승인 또는 반려만 할 수 있습니다.');
  const { data: cur } = await a.svc.from('schedule_adjustments').select('*').eq('id', id).maybeSingle();
  if (!cur) return NextResponse.json({ error: '기록을 찾을 수 없습니다.' }, { status: 404 });
  if (cur.status !== 'pending') return NextResponse.json({ error: '이미 처리된 기록입니다.' }, { status: 409 });
  const item = toAdjustment(cur);
  const decisionNote = text(b?.note, 200);
  const storeLabel = STORES.find((s) => s.id === item.store)?.label ?? item.store;
  let result = item.result;
  if (b.action === 'approve') {
    // 남긴 뒤에 근무가 바뀌었을 수 있어 지금 근무에 다시 얹는다
    const day = await loadDay(a.svc, item.store, item.date);
    if ('error' in day) return NextResponse.json({ error: day.error }, { status: 500 });
    const d = day.get(item.staffId);
    if (d?.split) return badRequest('하루에 근무 구간이 여럿인 날은 근무표에서 직접 고쳐주세요.');
    const base = baseOf(d);
    const r = adjustedShift(base, item.kind, item.minutes, item.result);
    if (typeof r === 'string') return badRequest(r);
    const failed = await writeActual(a.svc, { store: item.store, date: item.date, staffId: item.staffId, by: a.email }, r);
    if (failed) return NextResponse.json({ error: failed }, { status: 500 });
    result = r.segment;
  } else if (!decisionNote) return badRequest('반려 사유를 적어주세요.');
  const { error } = await a.svc
    .from('schedule_adjustments')
    .update({ status: b.action === 'approve' ? 'approved' : 'rejected', decided_by: a.email, decided_at: new Date().toISOString(), decision_note: decisionNote, result_start: result?.start ?? null, result_end: result?.end ?? null })
    .eq('id', id);
  if (error) return dbError(error);
  const what = `${storeLabel} 추가근무 ${fmtDuration(item.minutes)}`;
  await notifyStaff(a.svc, item.staffId, item.date, b.action === 'approve' ? '추가근무가 승인됐어요' : '추가근무가 반려됐어요', b.action === 'approve' ? `${what} · ${changeText(null, { segment: result, off: false }).replace('계획 없음 → ', '')}` : `${what} · ${decisionNote}`);
  return NextResponse.json({ ok: true });
}

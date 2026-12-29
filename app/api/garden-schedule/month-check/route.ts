import { NextResponse } from 'next/server';
import { sendPushToUsers } from '@/lib/notify';
import { badRequest, dbError, requireScheduleActor, requireScheduleEditor } from '@/lib/schedule/access';
import { fmtDuration } from '@/lib/schedule/adjust';
import { checkStatus, digestOf, requestTitle, sumChanges } from '@/lib/schedule/month-check';
import { loadChanges, notifyEditors, toCheck } from '@/lib/schedule/month-check-server';
import { isMonth } from '@/lib/schedule/month-confirm';
import { monthRange } from '@/lib/schedule/monthly';
import { kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// 월말 본인 확인(2026-12-29 대표 지시) — 규칙은 lib/schedule/month-check.ts
//  GET                                  : 로그인한 근무자 본인 — 가장 최근에 받은 확인 요청과 그 달 변동. 없으면 check: null
//  POST { month, answer, digest, note } : 근무자 본인의 답. differs 는 무엇이 다른지 적어야 하고 운영진에게 알림이 간다
//  PUT  { month, staffIds }             : 운영진 — 확인 요청 보내기(다시 보내기 포함). 앞서 한 답은 지우고 새로 받는다
const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export async function GET() {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  const { data: me } = await a.svc.from('schedule_staff').select('id').eq('user_id', a.userId).eq('active', true).maybeSingle();
  if (!me) return NextResponse.json({ check: null });
  const staffId = Number(me.id);
  const { data, error } = await a.svc.from('schedule_month_checks').select('*').eq('staff_id', staffId).order('month', { ascending: false }).limit(1);
  if (error) return dbError(error);
  if (!data?.length) return NextResponse.json({ check: null });
  const row = toCheck(data[0]);
  try {
    const changes = await loadChanges(a.svc, row.month, staffId);
    const [from, to] = monthRange(row.month);
    const { count, error: pErr } = await a.svc
      .from('schedule_adjustments')
      .select('id', { count: 'exact', head: true })
      .eq('staff_id', staffId)
      .eq('status', 'pending')
      .gte('work_date', from)
      .lte('work_date', to);
    if (pErr) return dbError(pErr);
    const digest = digestOf(changes);
    return NextResponse.json({ check: { month: row.month, status: checkStatus(row, digest), note: row.note, digest, sum: sumChanges(changes), changes, pending: count ?? 0 } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const a = await requireScheduleActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isMonth(b?.month)) return badRequest('달이 올바르지 않습니다.');
  if (b?.answer !== 'ok' && b?.answer !== 'differs') return badRequest('답을 골라주세요.');
  const note = b.answer === 'differs' ? text(b?.note, 300) : '';
  if (b.answer === 'differs' && !note) return badRequest('무엇이 다른지 적어주세요.');
  const { data: me } = await a.svc.from('schedule_staff').select('id, name').eq('user_id', a.userId).eq('active', true).maybeSingle();
  if (!me) return NextResponse.json({ error: '직원 명부에 계정이 이어져 있지 않습니다. 운영진에게 말해 주세요.' }, { status: 403 });
  const staffId = Number(me.id);
  try {
    const digest = digestOf(await loadChanges(a.svc, b.month, staffId));
    // 화면을 연 뒤에 내역이 바뀌었으면 본 적 없는 내역에 답하는 셈이라 받지 않는다
    if (b?.digest !== digest) return NextResponse.json({ error: '그사이 내역이 바뀌었어요. 다시 확인해 주세요.', stale: true }, { status: 409 });
    const { data, error } = await a.svc
      .from('schedule_month_checks')
      .update({ answer: b.answer, answered_at: new Date().toISOString(), digest, note })
      .eq('staff_id', staffId)
      .eq('month', b.month)
      .select('staff_id');
    if (error) return dbError(error);
    if (!data?.length) return NextResponse.json({ error: '확인 요청을 찾을 수 없습니다.' }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  if (b.answer === 'differs') await notifyEditors(a.svc, `${me.name} · ${Number(b.month.slice(5))}월 근무에 다른 점이 있대요`, note, `/garden/schedule/monthly?month=${b.month}`);
  return NextResponse.json({ ok: true });
}

export async function PUT(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  if (!isMonth(b?.month)) return badRequest('달이 올바르지 않습니다.');
  if (b.month > kstToday().slice(0, 7)) return badRequest('아직 오지 않은 달입니다.');
  const ids: number[] = Array.isArray(b?.staffIds) ? Array.from(new Set<number>(b.staffIds.map(Number))) : [];
  if (!ids.length || ids.length > 100 || ids.some((n) => !Number.isInteger(n))) return badRequest('보낼 사람이 없습니다.');
  const { data: staff, error: sErr } = await a.svc.from('schedule_staff').select('id, user_id').in('id', ids);
  if (sErr) return dbError(sErr);
  const targets = (staff ?? []).filter((s) => s.user_id).map((s) => ({ id: Number(s.id), userId: s.user_id as string }));
  if (!targets.length) return badRequest('앱 계정이 이어진 사람이 없습니다.');
  try {
    const changes = await loadChanges(a.svc, b.month);
    const now = new Date().toISOString();
    const { error } = await a.svc
      .from('schedule_month_checks')
      .upsert(targets.map((t) => ({ staff_id: t.id, month: b.month, requested_by: a.email, requested_at: now, answer: null, answered_at: null, digest: '', note: '' })), { onConflict: 'staff_id,month' });
    if (error) return dbError(error);
    await Promise.allSettled(
      targets.map((t) => {
        const s = sumChanges(changes.filter((c) => c.staffId === t.id));
        const parts = [s.added && `추가 ${fmtDuration(s.added)}`, s.reduced && `줄어든 ${fmtDuration(s.reduced)}`].filter(Boolean);
        return sendPushToUsers(a.svc, [t.userId], { title: requestTitle(b.month, s.count), body: `${parts.length ? `${parts.join(' · ')}. ` : ''}급여에 반영하기 전에 확인해 주세요.`, url: '/garden/schedule' });
      }),
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  return NextResponse.json({ ok: true, sent: targets.length });
}

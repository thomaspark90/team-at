import { NextResponse } from 'next/server';
import { isShiftType } from '@/lib/checklist/types';
import { badRequest, dbError, forbid, isDeviceFor, recordedBy, requireChecklistActor } from '@/lib/checklist/access';
import { canTakeOver, isCrewDecided, overrideFromMembers } from '@/lib/checklist/assignment';
import { loadCrews, saveOverride } from '@/lib/checklist/crew';
import { loadRules } from '@/lib/checklist/hours';
import { CREW_ASSIGNMENT, isClosedDay, isEnabledStore } from '@/lib/checklist/logic';
import { loadCrewPlan } from '@/lib/checklist/queries';
import { isStore } from '@/lib/schedule/access';
import { isYmd, kstToday } from '@/lib/teaching/kst';

export const runtime = 'nodejs';

// 조 구성 — 근무표는 바꾸지 않고 이 체크리스트의 조·책임자만 덧씌운다.
// GET ?store&date — 조 편성 화면(운영진).
// POST { store, date, shiftType, action }
//   set: { members, leadId } — 운영진. 오늘 이후, 미제출만.
//   handoff: { toStaffId } — 책임자 또는 운영진. 오늘, 미제출만.
//   takeover: { staffId? } — 맡기. 근무표가 없어 조가 정해지지 않은 오늘만, 지점 직원이 들어온다(2026-12-15 — 조가 정해졌으면 운영진이 조를 고친다).
//             공용 기기는 고른 사람(staffId)으로. 마지막에 맡은 사람이 책임자가 된다.

export async function GET(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  if (!a.editor) return forbid();
  const u = new URL(req.url).searchParams;
  const store = u.get('store');
  const date = u.get('date');
  if (!isStore(store) || !isYmd(date)) return badRequest('요청이 올바르지 않습니다.');
  try {
    return NextResponse.json(await loadCrewPlan(a.svc, store, date));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

const idList = (v: unknown): number[] | null => (Array.isArray(v) && v.every(Number.isInteger) ? Array.from(new Set(v as number[])) : null);

export async function POST(req: Request) {
  const a = await requireChecklistActor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => null);
  if (!b || !isStore(b.store) || !isYmd(b.date) || !isShiftType(b.shiftType)) return badRequest('요청이 올바르지 않습니다.');
  const { store, date, shiftType } = b;
  if (!CREW_ASSIGNMENT) return badRequest('담당 지정 기능이 꺼져 있습니다.');
  const today = kstToday();
  const device = isDeviceFor(a, store);
  if (!isEnabledStore(store) && !a.editor && !device) return badRequest('이 날짜·지점은 체크리스트가 없습니다.');

  const { data: run, error: runErr } = await a.svc.from('checklist_runs').select('submitted_at').eq('store', store).eq('work_date', date).eq('shift_type', shiftType).maybeSingle();
  if (runErr) return dbError(runErr);
  if (run?.submitted_at) return NextResponse.json({ error: '이미 제출된 체크리스트입니다. 다시 연 뒤에 바꿔 주세요.' }, { status: 409 });

  try {
    if (isClosedDay(store, date, (await loadRules(a.svc)).closed)) return badRequest('이 날짜·지점은 체크리스트가 없습니다.');
    const crews = await loadCrews(a.svc, date);
    if (!crews.shifts.some((d) => d.store === store && d.key === shiftType && !d.deleted)) return badRequest('없는 조입니다.');
    const crew = crews.of(store, shiftType);

    if (b.action === 'set') {
      if (!a.editor) return forbid();
      if (date < today) return badRequest('지난 날짜는 바꿀 수 없습니다.');
      const members = idList(b.members);
      if (!members || !members.every((id) => crews.people.has(id))) return badRequest('근무자가 올바르지 않습니다.');
      const leadId = b.leadId == null ? null : Number(b.leadId);
      // 조에서 뺀 사람의 대신 맡기 기록은 지운다 — 남겨 두면 다시 조에 들어온다
      const dropped = crew.takeovers.map((t) => t.staffId).filter((id) => !members.includes(id));
      if (dropped.length) {
        const { error } = await a.svc.from('checklist_takeovers').delete().eq('store', store).eq('work_date', date).eq('shift_type', shiftType).in('staff_id', dropped);
        if (error) return dbError(error);
      }
      const kept = crew.takeovers.map((t) => t.staffId).filter((id) => members.includes(id));
      await saveOverride(a.svc, store, date, shiftType, overrideFromMembers(crew.autoIds, kept, members, leadId), a.name);
      return NextResponse.json({ ok: true });
    }

    if (date !== today) return badRequest('오늘 체크리스트만 바꿀 수 있습니다.');

    if (b.action === 'handoff') {
      if (!a.editor && crew.leadId !== a.staffId) return forbid('책임자만 넘길 수 있습니다.');
      const to = Number(b.toStaffId);
      if (!crew.memberIds.includes(to)) return badRequest('같은 조 근무자에게만 넘길 수 있습니다.');
      if (!crews.people.get(to)?.linked) return badRequest('로그인 계정이 없는 근무자에게는 넘길 수 없습니다.');
      await saveOverride(a.svc, store, date, shiftType, { ...crew.override, leadStaffId: to }, a.name);
      return NextResponse.json({ ok: true });
    }

    if (b.action === 'takeover') {
      const by = await recordedBy(a, store, b.staffId);
      if ('error' in by) return badRequest(by.error);
      const who = device ? by.staffId : a.staffId;
      if (who == null) return forbid('근무자 명부에 계정이 연결되어 있지 않습니다.');
      if (!crew.memberIds.includes(who)) {
        if (isCrewDecided(crew.autoIds, crew.override)) return forbid('오늘 담당이 정해져 있습니다. 바꾸려면 운영진에게 말해 주세요.');
        if (!device && !canTakeOver(a, store)) return forbid('이 지점 직원만 맡을 수 있습니다.');
        const { error } = await a.svc
          .from('checklist_takeovers')
          .upsert({ store, work_date: date, shift_type: shiftType, staff_id: who, staff_name: by.name, taken_by: a.userId }, { onConflict: 'store,work_date,shift_type,staff_id', ignoreDuplicates: true });
        if (error) return dbError(error);
      }
      const removed = crew.override.removed.filter((id) => id !== who);
      await saveOverride(a.svc, store, date, shiftType, { ...crew.override, removed, leadStaffId: who }, by.name);
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  return badRequest('요청이 올바르지 않습니다.');
}

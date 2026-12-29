import type { SupabaseClient } from '@supabase/supabase-js';
import { isYmd, kstToday } from '@/lib/teaching/kst';
import { STORES, type StoreId } from '@/lib/types';
import { canPickOnDevice, canTakeOver, isCrewDecided, NO_OVERRIDE } from './assignment';
import type { ChecklistActor } from './access';
import { loadCrews, type Crew } from './crew';
import { loadRules } from './hours';
import { CREW_ASSIGNMENT, deadlineOf, shiftDeadline, isClosedDay, isDeviceFor, isPastDeadline, kstHm, isEnabledStore, isMissed, itemsDue, STORE_START } from './logic';
import { isTrialFor } from './trial';
import { type ChecklistCard, type ChecklistCategory, type ChecklistCheck, type ChecklistDay, type ChecklistItem, type CrewPlan, type ShiftType } from './types';

// 조회·쓰기 공용 — 조 구성은 lib/checklist/crew 가 근무표·수정값에서 매번 계산한다(스케줄을 고치면 바로 반영).

const ITEM_COLS = 'id, store, shift_type, section, label, detail, frequency, weekday, month_week, photo_required, active, origin, sort_order, category_id, due_time';
const CHECK_COLS = 'id, run_id, item_id, status, skip_reason, photo_path, photo_taken_at, photo_deleted_at, done_by_name, done_at';

/* eslint-disable @typescript-eslint/no-explicit-any */
export const toItem = (r: any): ChecklistItem => ({
  id: Number(r.id),
  store: r.store,
  shiftType: r.shift_type,
  section: r.section,
  label: r.label,
  detail: r.detail,
  frequency: r.frequency,
  weekday: r.weekday,
  monthWeek: r.month_week ?? 1,
  photoRequired: r.photo_required,
  active: r.active,
  origin: r.origin,
  sortOrder: r.sort_order,
  dueTime: r.due_time ?? null,
  categoryId: r.category_id == null ? null : Number(r.category_id),
});

export const loadCategories = async (svc: SupabaseClient, store?: StoreId): Promise<ChecklistCategory[]> => {
  let q = svc.from('checklist_categories').select('id, store, name, sort_order').order('sort_order').order('id');
  if (store) q = q.eq('store', store);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({ id: Number(r.id), store: r.store, name: r.name, sortOrder: r.sort_order }));
};

export const toCheck = (r: any): ChecklistCheck => ({
  id: Number(r.id),
  itemId: Number(r.item_id),
  status: r.status,
  skipReason: r.skip_reason,
  hasPhoto: !!r.photo_path,
  photoExpired: !!r.photo_deleted_at,
  photoTakenAt: r.photo_taken_at,
  doneByName: r.done_by_name,
  doneAt: r.done_at,
});

/** 지점별 지난 날 목록 고정을 마친 마지막 날(lib/checklist/freeze) */
export async function loadFrozen(svc: SupabaseClient): Promise<Partial<Record<StoreId, string>>> {
  const { data, error } = await svc.from('checklist_freeze').select('store, frozen_through');
  if (error) throw new Error(error.message);
  return Object.fromEntries((data ?? []).map((r: { store: string; frozen_through: string }) => [r.store, r.frozen_through]));
}

export const loadItems = async (svc: SupabaseClient, store?: StoreId): Promise<ChecklistItem[]> => {
  let q = svc.from('checklist_items').select(ITEM_COLS).is('deleted_at', null).order('sort_order').order('id');
  if (store) q = q.eq('store', store);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []).map(toItem);
};

/** 화면 하루치 — 누구나 전 지점 · 전 조를 본다(2026-12-15 대표 지시). 체크는 그 조만(card.onCrew). 장 순서는 그 지점의 조 순서. */
export async function loadDay(svc: SupabaseClient, date: string, actor: ChecklistActor): Promise<ChecklistDay> {
  const today = kstToday();
  const hm = kstHm();
  const { editor, staffId } = actor;
  const [crews, items, categories, { deadlines, closed }, frozen, runsRes] = await Promise.all([
    loadCrews(svc, date),
    loadItems(svc),
    loadCategories(svc),
    loadRules(svc),
    loadFrozen(svc),
    svc.from('checklist_runs').select('id, store, shift_type, submitted_at, submitted_by_name, items_snapshot').eq('work_date', date),
  ]);
  if (runsRes.error) throw new Error(runsRes.error.message);
  const runs = runsRes.data ?? [];
  const runIds = runs.map((r: any) => r.id);
  const [checksRes, reopensRes] = runIds.length
    ? await Promise.all([
        svc.from('checklist_checks').select(CHECK_COLS).in('run_id', runIds),
        svc.from('checklist_reopens').select('run_id, reopened_by_name, reopened_at').in('run_id', runIds).order('reopened_at'),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (checksRes.error) throw new Error(checksRes.error.message);
  if (reopensRes.error) throw new Error(reopensRes.error.message);

  const openStores = STORES.map((s) => s.id);
  const cards: ChecklistCard[] = [];
  const unlinked = new Set<string>();
  for (const store of openStores) {
    // 휴무로 바꾸기 전에 남긴 지난 기록은 보여 준다
    const trial = isTrialFor(actor, store); // 시험 체크 — 이 지점의 잠금을 따지지 않는다
    if (!trial && isClosedDay(store, date, closed) && !(date < today && runs.some((r: any) => r.store === store))) continue;
    // 조는 그 지점에 만들어 둔 순서대로. 지운 조는 그날 기록이 있을 때만 보여 준다
    for (const def of crews.shifts.filter((d) => d.store === store)) {
      const shiftType = def.key;
      const run = runs.find((r: any) => r.store === store && r.shift_type === shiftType);
      if (def.deleted && !run) continue;
      // 담당 지정이 꺼져 있으면 조·책임자 없이 지점 직원 전원이 담당
      const crew: Crew = CREW_ASSIGNMENT ? crews.of(store, shiftType) : { autoIds: [], memberIds: [], leadId: null, override: NO_OVERRIDE, takeovers: [], offAt: null };
      const members = crew.memberIds.map((id) => {
        const p = crews.people.get(id)!;
        return { id, name: p.name, linked: p.linked };
      });
      const device = isDeviceFor(actor, store);
      // 공용 기기로 지정된 지점은 직원 공개(ENABLED_STORES) 전이라도 그 기기에서 체크한다 — 양재천 태블릿 시범(2026-12-11)
      const usable = trial || editor || device || isEnabledStore(store);
      const onCrew = trial || usable && (CREW_ASSIGNMENT ? staffId != null && crew.memberIds.includes(staffId) : device || canTakeOver(actor, store));
      const crewDecided = isCrewDecided(crew.autoIds, crew.override);
      // 운영 시작 전 지난 날짜에 기록도 없으면 카드를 만들지 않는다
      const start = STORE_START[store];
      if (!trial && !run && date < today && (!start || date < start)) continue;
      // 제출한 날과 고정한 지난 날은 그때 목록 그대로. 고정했는데 행이 없으면 할 업무가 없던 날이다
      if (!trial && !run && date <= (frozen[store] ?? '')) continue;
      const snapshot = run?.submitted_at || date < today ? ((run?.items_snapshot ?? null) as ChecklistItem[] | null) : null;
      const cardItems = snapshot ?? itemsDue(items.filter((i) => i.store === store && i.shiftType === shiftType), date);
      // 그날 할 항목이 없고 기록도 없으면 장을 만들지 않는다(미들은 항목을 만든 지점에만 생긴다)
      if (!run && cardItems.length === 0) continue;
      if (date === today) members.filter((m) => !m.linked).forEach((m) => unlinked.add(m.name));
      // 여는 조는 그 조 근무자 퇴근 시각까지(2026-12-15)
      const limit = shiftDeadline(def.rule, deadlineOf(deadlines, store, date), crew.offAt);
      cards.push({
        store,
        date,
        shiftType,
        shiftName: def.name,
        members,
        leadId: crew.leadId,
        onCrew,
        crewDecided,
        canClaim: CREW_ASSIGNMENT && usable && date === today && !crewDecided && !run?.submitted_at && (device || canTakeOver(actor, store)),
        canSeePhotos: editor || onCrew || (device && date === today),
        isLead: staffId != null && crew.leadId === staffId,
        missed: isMissed(store, date, today, run?.submitted_at ?? null),
        closed: !trial && date === today && isPastDeadline(limit, date, today, hm),
        trial,
        deadline: limit,
        takeovers: crew.takeovers.map((t) => ({ name: t.name, at: t.at })),
        reopens: run ? (reopensRes.data ?? []).filter((x: any) => x.run_id === run.id).map((x: any) => ({ name: x.reopened_by_name, at: x.reopened_at })) : [],
        submittedAt: run?.submitted_at ?? null,
        submittedByName: run?.submitted_by_name ?? null,
        items: cardItems,
        checks: run ? (checksRes.data ?? []).filter((c: any) => c.run_id === run.id).map(toCheck) : [],
      });
    }
  }

  // 공용 기기의 이름 고르기 목록 — 그 지점 재직자 + 오늘 근무자(다른 지점에서 지원 온 사람 포함), 오늘 근무자가 앞
  const workers: ChecklistDay['workers'] = {};
  for (const store of actor.deviceStores) {
    const onDuty = crews.onDuty(store);
    workers[store] = Array.from(crews.people.values())
      .filter((p) => canPickOnDevice(p, store, onDuty))
      .map((p) => ({ id: p.id, name: p.name, onDuty: onDuty.has(p.id) }))
      .sort((a, b) => Number(b.onDuty) - Number(a.onDuty) || a.name.localeCompare(b.name, 'ko'));
  }

  return {
    date,
    today,
    editor,
    canManageItems: actor.canManageItems || actor.lockedStores.length > 0, // 잠긴 공용 기기도 설정으로 들어가 4자리를 넣는다
    deviceStores: actor.deviceStores,
    categories,
    workers,
    manageStores: actor.manageStores,
    assignment: CREW_ASSIGNMENT,
    canAct: date === today,
    myName: actor.name,
    linked: staffId != null,
    closedStores: openStores.filter((s) => isClosedDay(s, date, closed)),
    unpublishedStores: CREW_ASSIGNMENT && date === today ? openStores.filter((s) => cards.some((c) => c.store === s && !c.crewDecided)) : [],
    unlinked: editor ? Array.from(unlinked) : [],
    cards,
  };
}

/** 조 편성 화면 — 그 지점 재직자 + 그날 조에 든 사람. */
export async function loadCrewPlan(svc: SupabaseClient, store: StoreId, date: string): Promise<CrewPlan> {
  const [crews, runsRes] = await Promise.all([
    loadCrews(svc, date),
    svc.from('checklist_runs').select('shift_type, submitted_at').eq('store', store).eq('work_date', date),
  ]);
  if (runsRes.error) throw new Error(runsRes.error.message);
  const defs = crews.shifts.filter((d) => d.store === store && !d.deleted);
  const onDuty = new Set(defs.flatMap((d) => crews.of(store, d.key).memberIds));
  const plan = (t: ShiftType) => {
    const c = crews.of(store, t);
    return {
      autoIds: c.autoIds,
      memberIds: c.memberIds,
      leadId: c.leadId,
      pinnedLeadId: c.override.leadStaffId,
      submitted: (runsRes.data ?? []).some((r: any) => r.shift_type === t && r.submitted_at),
    };
  };
  return {
    date,
    store,
    editable: date >= kstToday(),
    published: crews.published.has(store),
    people: Array.from(crews.people.values())
      .filter((p) => onDuty.has(p.id) || (p.active && p.stores.includes(store)))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
      .map((p) => ({ id: p.id, name: p.name, linked: p.linked })),
    shifts: defs.map((d) => ({ key: d.key, name: d.name })),
    crews: Object.fromEntries(defs.map((d) => [d.key, plan(d.key)])),
  };
}

/** 체크 대상 항목 + 쓸 수 있는 run — 오늘·운영 지점·그 조 사람(운영진도 예외 없음, 담당 지정이 꺼져 있으면 지점 직원. 공용 기기는 고른 근무자면 조와 무관)·미제출만 통과. 실패 시 문구.
 *  pickedStaffId = 공용 기기에서 고른 사람(recordedBy 의 staffId). 개인 계정은 명부에 연결된 자기 자신.
 *  시험 체크 명단에 든 지점(trial.ts)은 날짜(앞날 제외) · 기한 · 조 · 휴무를 따지지 않는다 — 있는 조 · 미제출만 본다. */
export async function openRun(
  svc: SupabaseClient,
  actor: Pick<ChecklistActor, 'staffId' | 'editor' | 'staff' | 'stores' | 'deviceStores'> & { trialStores?: StoreId[] },
  input: { store: StoreId; date: string; shiftType: ShiftType; pickedStaffId: number | null },
): Promise<{ runId: number } | { error: string; status: number }> {
  const trial = isTrialFor(actor, input.store);
  if (trial ? !isYmd(input.date) || input.date > kstToday() : input.date !== kstToday()) return { error: '오늘 체크리스트만 기록할 수 있습니다.', status: 400 };
  // 직접 만든 조만 — 없는 조나 지운 조에는 기록을 만들지 않는다
  const [{ deadlines, closed }, defRes, crews] = await Promise.all([
    loadRules(svc),
    svc.from('checklist_shifts').select('key, name, crew_rule').eq('store', input.store).eq('key', input.shiftType).is('deleted_at', null).maybeSingle(),
    loadCrews(svc, input.date),
  ]);
  const { data: def, error: defErr } = defRes;
  if (defErr) return { error: defErr.message, status: 500 };
  if (!def) return { error: '없는 조입니다. 새로고침해 주세요.', status: 400 };
  const crew = crews.of(input.store, input.shiftType);
  // 기한이 지나면 운영진을 포함해 누구도 기록할 수 없다. 여는 조는 그 조 근무자 퇴근 시각까지
  const limit = shiftDeadline(def.crew_rule, deadlineOf(deadlines, input.store, input.date), CREW_ASSIGNMENT ? crew.offAt : null);
  if (!trial && isPastDeadline(limit, input.date, input.date, kstHm())) return { error: `오늘 ${def.name} 체크 기한(${limit})이 지났습니다.`, status: 400 };
  const device = isDeviceFor(actor, input.store);
  if (trial) {
    // 시험 체크 — 지점 공개 · 휴무 · 조를 따지지 않는다
  } else if ((!isEnabledStore(input.store) && !actor.editor && !device) || isClosedDay(input.store, input.date, closed)) return { error: '오늘 이 지점은 체크리스트가 없습니다.', status: 400 };
  else if (device) {
    // 공용 기기는 이름만 고르면 조를 따지지 않는다(2026-12-16 대표 지시) — 고르기 목록에 있는 사람인지만 본다
    const who = input.pickedStaffId == null ? undefined : crews.people.get(input.pickedStaffId);
    if (!who || !canPickOnDevice(who, input.store, crews.onDuty(input.store))) return { error: '이 지점 근무자 이름을 먼저 골라 주세요.', status: 403 };
  } else if (CREW_ASSIGNMENT) {
    const who = actor.staffId;
    if (who == null || !crew.memberIds.includes(who)) {
      return { error: isCrewDecided(crew.autoIds, crew.override) ? `오늘 ${def.name} 담당만 체크할 수 있습니다.` : `오늘 ${def.name} 담당이 정해지지 않았습니다. 「맡기」를 먼저 눌러 주세요.`, status: 403 };
    }
  } else if (!actor.editor && !canTakeOver(actor, input.store)) return { error: '이 지점 직원만 기록할 수 있습니다.', status: 403 };
  const { data, error } = await svc
    .from('checklist_runs')
    .upsert({ store: input.store, work_date: input.date, shift_type: input.shiftType }, { onConflict: 'store,work_date,shift_type' })
    .select('id, submitted_at')
    .single();
  if (error) return { error: error.message, status: 500 };
  if (data.submitted_at) return { error: '이미 제출된 체크리스트입니다.', status: 409 };
  return { runId: Number(data.id) };
}

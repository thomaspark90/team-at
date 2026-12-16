import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { LOOKAHEAD_DAYS, resolveHomeStore } from '@/lib/garden/home-store';
import { weekStartOf } from '@/lib/schedule/time';
import type { Shift } from '@/lib/schedule/types';
import { addDays, kstToday } from '@/lib/teaching/kst';

// 먼저 보여 줄 지점 — 지점을 고르는 화면들이 처음 열릴 때 이 지점으로 맞춘다.
// 2026-11-29: 지점이 하나만 배정된 계정은 그 지점(판교점 직원이 양재천 화면에서 잘못 조작하는 일 방지).
// 2026-12-16: 공용 기기는 그 기기의 지점, 직원은 오늘 근무표의 지점이 앞선다. 순서는 lib/garden/home-store.
// 본인 계정의 지점 하나만 돌려준다 — 근무표 내용은 싣지 않는다.
export const dynamic = 'force-dynamic';

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

export async function GET() {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const svc = serviceClient();
  if (!svc) return NextResponse.json({ store: null });

  const now = new Date();
  const today = kstToday(now);
  const until = addDays(today, LOOKAHEAD_DAYS);
  const [{ data: profile }, { data: devices }, { data: staff }] = await Promise.all([
    svc.from('profiles').select('stores').eq('user_id', user.id).maybeSingle(),
    svc.from('checklist_devices').select('store').eq('email', (user.email ?? '').toLowerCase()),
    svc.from('schedule_staff').select('id, home_store, stores').eq('user_id', user.id).eq('active', true).maybeSingle(),
  ]);

  let shifts: Shift[] = [];
  let published = new Set<string>();
  if (staff) {
    const [weekRes, shiftRes] = await Promise.all([
      svc.from('schedule_weeks').select('store, week_start').eq('status', 'published').gte('week_start', weekStartOf(today)).lte('week_start', until),
      svc.from('schedule_shifts').select('id, work_date, store, staff_id, kind, start_min, end_min, is_off').eq('staff_id', staff.id).gte('work_date', today).lte('work_date', until),
    ]);
    published = new Set((weekRes.data ?? []).map((w) => `${w.store}|${w.week_start}`));
    shifts = (shiftRes.data ?? []).map((r) => ({
      id: Number(r.id),
      date: r.work_date,
      store: r.store,
      staffId: Number(r.staff_id),
      kind: r.kind,
      start: r.start_min ?? undefined,
      end: r.end_min ?? undefined,
      isOff: r.is_off,
    })) as Shift[];
  }

  const assigned = strings(profile?.stores);
  const roster = staff ? (strings(staff.stores).length ? strings(staff.stores) : [String(staff.home_store)]) : [];
  const kst = new Date(now.getTime() + 9 * 3600_000);
  const store = resolveHomeStore({
    deviceStores: (devices ?? []).map((d) => String(d.store)),
    assignedStores: assigned.length ? assigned : roster,
    shifts,
    isPublished: (s) => published.has(`${s.store}|${weekStartOf(s.date)}`),
    today,
    nowMin: kst.getUTCHours() * 60 + kst.getUTCMinutes(),
  });
  return NextResponse.json({ store });
}

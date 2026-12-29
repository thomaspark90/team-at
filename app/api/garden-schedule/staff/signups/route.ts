import { NextResponse } from 'next/server';
import { badRequest, dbError, isStore, requireScheduleEditor } from '@/lib/schedule/access';
import { notifySignupApproved } from '@/lib/account/signup-notify';
import { IDENTITY_REQUIRED, identityConfirmed } from '@/lib/account/identity-check';
import { ensureStaffLink, staffNameRows } from '@/lib/staff/directory';
import { rosterMatch } from '@/lib/staff/names';
import { STORES, type StoreId } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 15;

// 가입 신청 승인(운영진 위임, 2026-11-06) — GET 대기 목록 / POST { userId, stores: [주로 근무하는 지점, …], identityConfirmed: true } 승인 / DELETE { userId } 거절.
// 운영진은 스탭 역할로만 승인한다. 매니저 역할·페이지 권한은 대표가 설정에서 바꾼다.
// 승인하면 명부에 연결되고, 명부에 없는 이름은 재직자로 추가된다.

export async function GET() {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const [{ data, error }, { data: roster, error: rErr }] = await Promise.all([
    a.svc.from('profiles').select('user_id, display_name, stores, created_at').eq('status', 'pending').order('created_at'),
    a.svc.from('schedule_staff').select('name, active, home_store, stores'),
  ]);
  if (error || rErr) return dbError((error ?? rErr)!);
  const rows = roster ?? [];
  return NextResponse.json({
    signups: (data ?? []).map((p) => ({
      userId: p.user_id as string,
      name: p.display_name as string,
      requestedAt: p.created_at as string,
      match: rosterMatch(p.display_name as string, rows as { name: string; active: boolean }[]),
      homeStore: rows.find((r) => r.name === p.display_name)?.home_store ?? null,
      rosterStores: ((rows.find((r) => r.name === p.display_name)?.stores as string[] | null) ?? []).filter(isStore),
      requestedStore: (p.stores as string[] | null)?.find(isStore) ?? null, // 신청자가 고른 지점(2026-12-16 이전 신청은 비어 있다)
    })),
  });
}

export async function POST(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  const userId = String(b?.userId ?? '');
  if (!userId) return badRequest('신청을 선택하세요.');
  const stores: StoreId[] = Array.isArray(b?.stores) ? Array.from(new Set<StoreId>(b.stores.filter(isStore))) : [];
  if (!stores.length) return badRequest('지점을 선택하세요. 화면이 오래됐으면 새로고침하세요.');
  if (!identityConfirmed(b)) return badRequest(IDENTITY_REQUIRED);

  // status 조건까지 걸어, 이미 처리된 신청이나 기존 계정의 역할을 바꾸는 일이 없게 한다
  const { data: p, error } = await a.svc
    .from('profiles')
    .update({ status: 'active', role: 'staff', stores, updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('status', 'pending')
    .select('display_name, contact_email')
    .maybeSingle();
  if (error) return dbError(error);
  if (!p) return NextResponse.json({ error: '이미 처리된 신청입니다.' }, { status: 409 });

  await ensureStaffLink(a.svc, { userId, name: p.display_name as string, store: stores[0], stores });
  const { data: role } = await a.svc.from('profile_roles').select('label').eq('key', 'staff').maybeSingle();
  await notifySignupApproved(a.svc, {
    name: p.display_name as string,
    contactEmail: p.contact_email as string | null,
    roleLabel: (role?.label as string | undefined) ?? '스탭',
    storeLabels: stores.map((id) => STORES.find((s) => s.id === id)?.short ?? id),
  }).catch((e) => console.error('signup approved notify 실패:', e));
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const a = await requireScheduleEditor();
  if (a instanceof NextResponse) return a;
  const b = await req.json().catch(() => ({}));
  const userId = String(b?.userId ?? '');
  if (!userId) return badRequest('신청을 선택하세요.');
  // 대기 중인 신청만 지울 수 있다 — 운영진이 기존 계정을 삭제하는 길을 만들지 않는다
  const { data: p } = await a.svc.from('profiles').select('status').eq('user_id', userId).maybeSingle();
  if (p?.status !== 'pending') return NextResponse.json({ error: '이미 처리된 신청입니다.' }, { status: 409 });
  const { error } = await a.svc.auth.admin.deleteUser(userId);
  if (error) return dbError(error);
  await a.svc.from('garden_tab_access').delete().eq('user_id', userId);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';
import { resolveRole, isOwner } from '@/lib/finance/access';
import { NAME_RE, newInternalEmail, newPin, normalizeName, pinToPassword } from '@/lib/account/simple-login';
import { STORES, type StoreId } from '@/lib/types';
import { loadRoles } from '@/lib/account/roles';
import { notifySignupApproved } from '@/lib/account/signup-notify';
import { IDENTITY_REQUIRED, identityConfirmed } from '@/lib/account/identity-check';
import { SIMPLE_ACCOUNT_TABS } from '@/lib/garden/tabs';
import { ensureStaffLink, syncStaffName } from '@/lib/staff/directory';

export const runtime = 'nodejs';
export const maxDuration = 15;

// 간편 계정 관리 — admin(대표) 전용. /settings 의 '간편 계정' 섹션이 사용.
// GET: 프로필 전체(간편 계정 + 프로필만 있는 구글 계정)
// POST { name, role, stores }: 계정 발급 — 내부 이메일 auth 계정 + 프로필 + 기본 권한(가든 섹션·교육 탭).
//   응답의 pin 은 이때 한 번만 보여준다(저장하지 않음). 첫 로그인 때 본인이 바꿔야 한다.
// PATCH { userId, name?, role?, stores?, resetPin?, approve? }: 프로필 수정 / 비밀번호 초기화(새 pin 응답, 잠금 해제)
//   / approve: true — 가입 신청(status=pending) 승인. 역할·지점과 identityConfirmed: true(본인 확인)를 함께 보내야 한다.
// DELETE { userId }: 간편 계정 삭제(auth 계정·프로필·요청·기록 cascade + 권한 행). 구글 계정 프로필은 프로필만 삭제.

const STORE_IDS = STORES.map((s) => s.id);

async function requireAdmin() {
  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }) };
  if ((await resolveRole(session, user)) !== 'admin') {
    return { error: NextResponse.json({ error: '관리자만 할 수 있습니다.' }, { status: 403 }) };
  }
  const svc = serviceClient();
  if (!svc) return { error: NextResponse.json({ error: '서버 설정 누락' }, { status: 500 }) };
  return { user, svc };
}

const parseStores = (v: unknown): StoreId[] | null => {
  if (!Array.isArray(v)) return null;
  const out = v.map(String).filter((s): s is StoreId => (STORE_IDS as string[]).includes(s));
  return out.length ? Array.from(new Set(out)) : null;
};
// 역할은 finance.profile_roles 에 있는 키만 — 대표가 설정에서 추가한 역할 포함
const parseRole = async (svc: import('@supabase/supabase-js').SupabaseClient, v: unknown): Promise<string | null> => {
  const key = String(v ?? '');
  if (!key) return null;
  const roles = await loadRoles(svc);
  return roles.some((r) => r.key === key) ? key : null;
};

export async function GET() {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  const { data, error } = await g.svc
    .from('profiles')
    .select('user_id, display_name, role, stores, simple_login, roster_only, pin_reset_required, locked_until, status, created_at, contact_email, can_view_comments')
    .order('status') // active 먼저, pending 뒤 — 화면은 status 로 나눠 보여준다
    .order('role', { ascending: false })
    .order('display_name');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ profiles: data ?? [], roles: await loadRoles(g.svc) });
}

export async function POST(req: Request) {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  const body = await req.json().catch(() => ({}));
  const name = normalizeName(body?.name);
  const role = await parseRole(g.svc, body?.role);
  const stores = parseStores(body?.stores);
  if (!NAME_RE.test(name)) return NextResponse.json({ error: '이름은 한글·영문·숫자 1~12자입니다.' }, { status: 400 });
  if (!role || !stores) return NextResponse.json({ error: '역할과 지점을 선택하세요.' }, { status: 400 });

  const { data: dup } = await g.svc.from('profiles').select('user_id').eq('display_name', name).maybeSingle();
  if (dup) return NextResponse.json({ error: `'${name}' 이름이 이미 있습니다. "박연재(판교)"처럼 구분해 주세요.` }, { status: 409 });

  const email = newInternalEmail();
  const pin = newPin();
  let password: string;
  try {
    password = pinToPassword(email, pin);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '서버 설정 누락' }, { status: 500 });
  }
  const { data: created, error: createErr } = await g.svc.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: name, simple_login: true },
  });
  if (createErr || !created.user) return NextResponse.json({ error: createErr?.message ?? '계정 생성 실패' }, { status: 500 });
  const userId = created.user.id;

  const { error: profErr } = await g.svc.from('profiles').insert({
    user_id: userId,
    display_name: name,
    role,
    stores,
    simple_login: true,
    pin_reset_required: true,
    created_by: g.user.email ?? '',
  });
  if (profErr) {
    await g.svc.auth.admin.deleteUser(userId);
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }
  // 기본 권한: 가든 섹션 + 교육 탭만. 이후 '페이지 접근 권한'에서 넓힐 수 있다.
  await g.svc
    .from('garden_tab_access')
    .upsert({ user_id: userId, email, sections: ['garden'], tabs: SIMPLE_ACCOUNT_TABS, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });

  await ensureStaffLink(g.svc, { userId, name, store: stores[0] });
  return NextResponse.json({ ok: true, userId, name, role, stores, pin });
}

export async function PATCH(req: Request) {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId ?? '');
  if (!userId) return NextResponse.json({ error: 'userId 가 필요합니다.' }, { status: 400 });
  const { data: profile } = await g.svc
    .from('profiles')
    .select('user_id, display_name, simple_login, roster_only, status, contact_email')
    .eq('user_id', userId)
    .maybeSingle();
  if (!profile) return NextResponse.json({ error: '프로필을 찾을 수 없습니다.' }, { status: 404 });

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body?.approve === true) {
    if (profile.status !== 'pending') return NextResponse.json({ error: '승인 대기 상태가 아닙니다.' }, { status: 400 });
    if (!(await parseRole(g.svc, body?.role)) || !parseStores(body?.stores)) {
      return NextResponse.json({ error: '승인하려면 역할과 지점을 지정하세요.' }, { status: 400 });
    }
    if (!identityConfirmed(body)) return NextResponse.json({ error: IDENTITY_REQUIRED }, { status: 400 });
    patch.status = 'active';
  }
  if (body?.name !== undefined) {
    const name = normalizeName(body.name);
    if (!NAME_RE.test(name)) return NextResponse.json({ error: '이름은 한글·영문·숫자 1~12자입니다.' }, { status: 400 });
    if (name !== profile.display_name) {
      const { data: dup } = await g.svc.from('profiles').select('user_id').eq('display_name', name).maybeSingle();
      if (dup) return NextResponse.json({ error: `'${name}' 이름이 이미 있습니다.` }, { status: 409 });
    }
    patch.display_name = name;
  }
  if (body?.role !== undefined) {
    const role = await parseRole(g.svc, body.role);
    if (!role) return NextResponse.json({ error: '역할이 올바르지 않습니다.' }, { status: 400 });
    patch.role = role;
  }
  if (body?.stores !== undefined) {
    const stores = parseStores(body.stores);
    if (!stores) return NextResponse.json({ error: '지점을 하나 이상 선택하세요.' }, { status: 400 });
    patch.stores = stores;
  }
  // 교육 코멘트 열람 권한 — 대표가 계정별로 지정
  if (body?.canViewComments !== undefined) patch.can_view_comments = body.canViewComments === true;

  let pin: string | undefined;
  if (body?.resetPin === true) {
    // 명부 등록 계정(로그인 없음)은 여기서 '로그인 열기' — 비밀번호를 발급하며 간편 계정으로 전환
    if (!profile.simple_login && !profile.roster_only) return NextResponse.json({ error: '간편 계정만 초기화할 수 있습니다.' }, { status: 400 });
    if (profile.roster_only) {
      patch.simple_login = true;
      patch.roster_only = false;
    }
    const { data: authUser } = await g.svc.auth.admin.getUserById(userId);
    const email = authUser?.user?.email;
    if (!email) return NextResponse.json({ error: '계정을 찾을 수 없습니다.' }, { status: 404 });
    pin = newPin();
    const { error } = await g.svc.auth.admin.updateUserById(userId, { password: pinToPassword(email, pin) });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    patch.pin_reset_required = true;
    patch.failed_attempts = 0;
    patch.locked_until = null;
  }

  const { error } = await g.svc.from('profiles').update(patch).eq('user_id', userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (patch.display_name) await syncStaffName(g.svc, userId, patch.display_name as string);
  if (patch.status === 'active') {
    await ensureStaffLink(g.svc, {
      userId,
      name: String(patch.display_name ?? profile.display_name),
      store: (patch.stores as StoreId[] | undefined)?.[0],
    });
  }

  // 승인 완료 → 신청자가 적은 연락 이메일로 안내(없으면 스킵). 실패해도 승인은 이미 끝난 상태.
  if (patch.status === 'active') {
    const roles = await loadRoles(g.svc);
    const roleKey = String(patch.role ?? '');
    const storeIds = (patch.stores as StoreId[] | undefined) ?? [];
    await notifySignupApproved(g.svc, {
      name: String(patch.display_name ?? profile.display_name),
      contactEmail: profile.contact_email,
      roleLabel: roles.find((r) => r.key === roleKey)?.label ?? roleKey,
      storeLabels: storeIds.map((id) => STORES.find((s) => s.id === id)?.short ?? id),
    }).catch((e) => console.error('signup approved notify 실패:', e));
  }
  return NextResponse.json({ ok: true, pin });
}

export async function DELETE(req: Request) {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  const body = await req.json().catch(() => ({}));
  const userId = String(body?.userId ?? '');
  if (!userId) return NextResponse.json({ error: 'userId 가 필요합니다.' }, { status: 400 });
  if (userId === g.user.id) return NextResponse.json({ error: '본인 계정은 삭제할 수 없습니다.' }, { status: 400 });
  const { data: profile } = await g.svc.from('profiles').select('user_id, simple_login').eq('user_id', userId).maybeSingle();
  if (!profile) return NextResponse.json({ error: '프로필을 찾을 수 없습니다.' }, { status: 404 });

  if (profile.simple_login) {
    const { data: authUser } = await g.svc.auth.admin.getUserById(userId);
    if (isOwner(authUser?.user?.email)) return NextResponse.json({ error: '대표 계정은 삭제할 수 없습니다.' }, { status: 400 });
    // auth 삭제로 프로필·위시·일정·기록이 cascade 된다
    const { error } = await g.svc.auth.admin.deleteUser(userId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    await g.svc.from('garden_tab_access').delete().eq('user_id', userId);
    return NextResponse.json({ ok: true });
  }
  // 구글 계정은 프로필만 지운다 — 계정 자체는 '페이지 접근 권한'에서 다룬다
  const { error } = await g.svc.from('profiles').delete().eq('user_id', userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

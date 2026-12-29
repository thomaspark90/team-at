import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { isOwner } from '@/lib/finance/access';
import { parseViewAs, serializeViewAs, VIEW_AS_COOKIE, VIEW_AS_MAX_AGE } from '@/lib/access/view-as';
import { createClient } from '@/lib/supabase/server';
import { serviceClient } from '@/lib/supabase/service';

export const runtime = 'nodejs';

// 직원 화면으로 보기(lib/access/view-as) — 대표 전용. 판정은 늘 진짜 로그인 계정으로 한다(real).
// GET    : { canUse, active, people } — 대표가 아니면 canUse: false 만
// POST   : { userId } 그 계정 화면으로 보기 시작
// DELETE : 끝내기

async function realOwner() {
  const supabase = await createClient({ real: true });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user && isOwner(user.email) ? user : null;
}

export async function GET() {
  const me = await realOwner();
  if (!me) return NextResponse.json({ canUse: false });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  const [users, { data: staff }, { data: profiles }] = await Promise.all([
    svc.auth.admin.listUsers({ page: 1, perPage: 500 }),
    svc.from('schedule_staff').select('user_id, name, active').not('user_id', 'is', null),
    svc.from('profiles').select('user_id, display_name'),
  ]);
  if (users.error) return NextResponse.json({ error: users.error.message }, { status: 500 });
  const staffName = new Map((staff ?? []).filter((s) => s.active).map((s) => [s.user_id as string, s.name as string]));
  const profileName = new Map((profiles ?? []).map((p) => [p.user_id as string, p.display_name as string | null]));
  const people = users.data.users
    .filter((u) => u.email && u.id !== me.id)
    .map((u) => ({ id: u.id, email: u.email!, name: staffName.get(u.id) ?? profileName.get(u.id) ?? u.email!.split('@')[0], staff: staffName.has(u.id) }))
    .sort((a, b) => Number(b.staff) - Number(a.staff) || a.name.localeCompare(b.name, 'ko'));
  return NextResponse.json({ canUse: true, active: parseViewAs(cookies().get(VIEW_AS_COOKIE)?.value), people });
}

export async function POST(req: Request) {
  if (!(await realOwner())) return NextResponse.json({ error: '대표만 쓸 수 있습니다.' }, { status: 403 });
  const svc = serviceClient();
  if (!svc) return NextResponse.json({ error: '서버 설정 누락' }, { status: 500 });
  const b = await req.json().catch(() => null);
  const { data, error } = await svc.auth.admin.getUserById(String(b?.userId ?? ''));
  if (error || !data.user?.email) return NextResponse.json({ error: '계정을 찾지 못했습니다.' }, { status: 400 });
  const [{ data: staff }, { data: profile }] = await Promise.all([
    svc.from('schedule_staff').select('name').eq('user_id', data.user.id).maybeSingle(),
    svc.from('profiles').select('display_name').eq('user_id', data.user.id).maybeSingle(),
  ]);
  const target = { id: data.user.id, email: data.user.email.toLowerCase(), name: (staff?.name as string | undefined) ?? (profile?.display_name as string | undefined) ?? data.user.email.split('@')[0] };
  const res = NextResponse.json({ active: target });
  res.cookies.set({ name: VIEW_AS_COOKIE, value: serializeViewAs(target), httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: VIEW_AS_MAX_AGE });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ active: null });
  res.cookies.set({ name: VIEW_AS_COOKIE, value: '', path: '/', maxAge: 0 });
  return res;
}

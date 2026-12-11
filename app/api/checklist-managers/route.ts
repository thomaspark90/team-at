import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { resolveRole } from '@/lib/finance/access';
import { logActivity } from '@/lib/finance/activity';
import { isStore } from '@/lib/schedule/access';
import { STORES } from '@/lib/types';

export const runtime = 'nodejs';

// 지점별 체크리스트 관리 담당(finance.checklist_managers) 지정 — 권한 표의 '체크리스트 관리 · 지점' 칸이 쓴다(2026-12-04).
// 담당은 그 지점의 오픈·미들·마감 항목을 만들고 고치고 보관한다. 운영진은 지정 없이 전 지점을 관리한다.
// 판정은 lib/checklist/access.ts 가 이 테이블을 읽어서 한다.
// 같은 표의 '체크리스트 공용 기기 · 지점' 칸(finance.checklist_devices, 2026-12-11)도 여기서 — 매장 공용 태블릿 계정을 지정하면
// 그 지점 체크리스트를 쓰되 체크·제출·제안마다 근무자 이름을 고른다.
// GET: { managers: [{ email, store }], devices: [...] } / POST: { email, store, on, kind?: 'manager' | 'device' } — 둘 다 재무 관리자(admin) 전용.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }) };
  if ((await resolveRole(supabase, user)) !== 'admin') {
    return { error: NextResponse.json({ error: '관리자만 변경할 수 있습니다.' }, { status: 403 }) };
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { error: NextResponse.json({ error: '서버 설정 누락' }, { status: 500 }) };
  return { supabase, user, svc: createServiceClient(url, key, { db: { schema: 'finance' } }) };
}

type Svc = ReturnType<typeof createServiceClient>;
const TABLE = { manager: 'checklist_managers', device: 'checklist_devices' } as const;
const LABEL = { manager: '체크리스트 관리 담당', device: '체크리스트 공용 기기' } as const;
const read = async (svc: Svc, table: string) => {
  const { data, error } = await svc.from(table).select('email, store').order('email');
  if (error) throw new Error(error.message);
  return (data ?? []) as { email: string; store: string }[];
};
const list = async (svc: Svc) => {
  const [managers, devices] = await Promise.all([read(svc, TABLE.manager), read(svc, TABLE.device)]);
  return { managers, devices };
};

export async function GET() {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  try {
    return NextResponse.json(await list(g.svc as Svc));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const g = await requireAdmin();
  if ('error' in g) return g.error;
  const body = await req.json().catch(() => ({}));
  const email = String(body?.email ?? '').trim().toLowerCase();
  const store = body?.store;
  const on = body?.on === true;
  const kind: keyof typeof TABLE = body?.kind === 'device' ? 'device' : 'manager';
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: '이메일 형식이 올바르지 않습니다.' }, { status: 400 });
  if (!isStore(store)) return NextResponse.json({ error: '지점이 올바르지 않습니다.' }, { status: 400 });

  const svc = g.svc as Svc;
  const { error } = on
    ? await svc.from(TABLE[kind]).upsert({ email, store } as never, { onConflict: 'email,store' })
    : await svc.from(TABLE[kind]).delete().eq('email', email).eq('store', store);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const label = STORES.find((s) => s.id === store)?.label ?? store;
  await logActivity(g.supabase, g.user, `${LABEL[kind]} 변경`, `${email} · ${label} · ${on ? '지정' : '해제'}`);
  try {
    return NextResponse.json(await list(svc));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

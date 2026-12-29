import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { isOwner } from '@/lib/finance/access';
import { parseViewAs, VIEW_AS_COOKIE, type ViewAsTarget } from '@/lib/access/view-as';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** 직원 화면으로 보기 — 진짜 로그인 계정이 대표일 때만 「지금 사용자」를 대상 계정으로 바꿔 돌려준다(lib/access/view-as). DB 조회는 대표의 세션 그대로 나간다. */
function applyViewAs(client: SupabaseClient, target: ViewAsTarget) {
  const auth = client.auth as any;
  const swap = (user: any) => (user && isOwner(user.email) ? { ...user, id: target.id, email: target.email, user_metadata: { full_name: target.name, name: target.name } } : user);
  const getUser = auth.getUser.bind(auth);
  const getSession = auth.getSession.bind(auth);
  auth.getUser = async (...args: any[]) => {
    const r = await getUser(...args);
    return r?.data?.user ? { ...r, data: { ...r.data, user: swap(r.data.user) } } : r;
  };
  auth.getSession = async () => {
    const r = await getSession();
    return r?.data?.session?.user ? { ...r, data: { ...r.data, session: { ...r.data.session, user: swap(r.data.session.user) } } } : r;
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// 서버(서버 컴포넌트·route handler)용 Supabase 클라이언트
// real: true = 보기 모드를 적용하지 않은 진짜 로그인 계정(보기 모드를 켜고 끄는 API 전용).
export async function createClient(opts: { real?: boolean } = {}) {
  const cookieStore = await cookies();
  const target = opts.real ? null : parseViewAs(cookieStore.get(VIEW_AS_COOKIE)?.value);
  const client = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // 서버 컴포넌트에서 호출되면 무시(세션 갱신은 미들웨어가 담당)
          }
        },
      },
    }
  );
  if (target) applyViewAs(client, target);
  return client;
}

// 보호 페이지(서버 컴포넌트) 전용 — 미들웨어가 이 요청을 이미 auth.getUser()(원격 검증)로
// 통과시켰으므로, 페이지에서는 쿠키만 로컬 디코드하는 getSession()으로 충분하다(네트워크 왕복 없음).
// ⚠️ 미들웨어를 거치지 않는 경로(route handler 등)에서는 쓰지 말 것 — 그런 곳은 auth.getUser()를 써야 한다.
export async function getSessionUser(supabase: SupabaseClient) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user ?? null;
}

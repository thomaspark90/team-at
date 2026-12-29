// 직원 화면으로 보기(2026-12-29 대표 지시) — 대표가 다른 계정에게 화면이 어떻게 보이는지 확인하는 보기 전용 모드.
//  · 쿠키(ta_view_as)에 대상 계정을 담는다. 쿠키는 진짜 로그인 계정이 대표일 때만 통한다 — 그 밖의 계정이 쿠키를 만들어 넣어도 아무 일도 일어나지 않는다.
//  · 서버(lib/supabase/server createClient)와 미들웨어가 「지금 사용자」를 대상 계정으로 바꿔 읽어, 탭 · 홈 · 내 차례가 그 사람 기준으로 나온다.
//  · 보는 동안 저장(GET 이 아닌 API 요청)은 미들웨어가 모두 막는다 — 그 사람 이름으로 기록이 남지 않게. 끝내기(/api/view-as)만 예외.
//  · 한계: 조회는 대표의 세션으로 나가므로, DB 가 로그인 계정 기준(RLS)으로 걸러 주는 일부 목록은 대표 것이 보일 수 있다.

export const VIEW_AS_COOKIE = 'ta_view_as';
export const VIEW_AS_API = '/api/view-as';
export const VIEW_AS_MAX_AGE = 60 * 60; // 1시간 — 켜 둔 채 잊어도 풀린다

export interface ViewAsTarget {
  id: string;
  email: string;
  name: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const serializeViewAs = (t: ViewAsTarget): string => encodeURIComponent(JSON.stringify({ id: t.id, email: t.email, name: t.name }));

/** 쿠키 값 → 대상 계정. 모양이 맞지 않으면 null(보기 모드 아님) */
export function parseViewAs(value: string | undefined | null): ViewAsTarget | null {
  if (!value) return null;
  try {
    const j = JSON.parse(decodeURIComponent(value)) as Partial<ViewAsTarget>;
    if (typeof j.id !== 'string' || !UUID.test(j.id) || typeof j.email !== 'string' || !j.email.includes('@')) return null;
    return { id: j.id, email: j.email.toLowerCase(), name: typeof j.name === 'string' ? j.name : j.email.split('@')[0] };
  } catch {
    return null;
  }
}

/** 보는 동안 막을 요청인가 — 저장하는 API(끝내기 제외) */
export const isBlockedWhileViewing = (method: string, path: string): boolean => path.startsWith('/api/') && path !== VIEW_AS_API && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
export const VIEW_AS_BLOCKED = '직원 화면으로 보는 중에는 저장할 수 없습니다. 보기 전용입니다.';

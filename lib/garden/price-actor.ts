import { serviceClient } from '@/lib/supabase/service';
import { nameResolver, profileMap } from '@/lib/teaching/queries';
import { isOwner } from '@/lib/finance/access';
import { OWNER_LABEL, type PriceActor } from '@/lib/garden/price-log';

/** 판매가를 바꾼 사람 — 대표는 '연재님', 그 밖은 프로필 이름(없으면 이메일 앞부분). 이름을 못 찾아도 저장은 막지 않는다(서버 전용) */
export async function priceActor(user: { id: string; email?: string | null }): Promise<PriceActor> {
  const email = user.email ?? '';
  if (isOwner(email)) return { email, name: OWNER_LABEL };
  let name = email.split('@')[0];
  try {
    const svc = serviceClient();
    if (svc) name = await nameResolver(svc, await profileMap(svc, [user.id]))(user.id);
  } catch (e) {
    console.error('판매가 변경자 이름 조회 실패:', e);
  }
  return { email, name };
}

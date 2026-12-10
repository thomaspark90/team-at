import { get } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { needsPrice } from '@/lib/garden/gift';
import type { BeanMetaStore } from '@/lib/types';
import { dripRecipeRecords, purchaseRecords } from '@/lib/blob-records';
import { beanKeyOf } from '@/lib/garden/lots';
import { createClient } from '@/lib/supabase/server';
import { requireGardenTab } from '@/lib/access/guard';
import { isBeanArchived } from '@/lib/garden/bean-groups';

// 가든 메뉴 배지 건수 한 방 조회 — 판매가 미책정(unpriced)·레시피 미설정 원두(unset).
// 예전엔 /api/purchases?scope=unpriced-count 와 /api/garden-recipes?scope=unset-count 를 따로 불러
// 발주 기록 전체를 두 번 읽고 로그인·권한 확인도 두 번 했다. 여기서는 한 번씩만.
// 권한은 원본 두 조회와 같게 — 통과한 쪽 숫자만 내리고(아니면 null), 둘 다 막히면 403.
// 세는 기준도 원본과 같다(작업 보드 '레시피 미설정 원두' 카드와 같은 기준).

async function readBeanStore(): Promise<BeanMetaStore | null> {
  const res = await get('data/garden-beans.json', { access: 'private', useCache: false });
  if (!res) return null;
  try {
    return JSON.parse(await new Response(res.stream).text()) as BeanMetaStore;
  } catch {
    return null;
  }
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const [purchasesDenied, recipesDenied] = await Promise.all([
    requireGardenTab(supabase, user, ['pricing', 'saleprice', 'recipes', 'dashboard', 'beancard']),
    requireGardenTab(supabase, user, ['recipes', 'dashboard', 'recommended', 'beancard', 'saleprice', 'pricing']),
  ]);
  if (purchasesDenied && recipesDenied) return purchasesDenied;

  const [purchases, recipes, beanStore] = await Promise.all([
    purchaseRecords.readAll(),
    recipesDenied ? Promise.resolve([]) : dripRecipeRecords.readAll(),
    recipesDenied ? Promise.resolve(null) : readBeanStore(),
  ]);

  const unpriced = purchasesDenied ? null : purchases.filter(needsPrice).length;

  let unset: number | null = null;
  if (!recipesDenied) {
    const has = new Set(recipes.map((r) => r.beanKey));
    // 아카이브한 원두(재발주 전)는 미설정으로 세지 않는다 — 아카이브에서 레시피를 지운 경우
    const metaByBean = new Map((beanStore?.beans ?? []).map((b) => [b.beanKey, b]));
    const latest = new Map<string, string>();
    for (const p of purchases) {
      const k = beanKeyOf(p);
      if (!latest.has(k) || p.createdAt.localeCompare(latest.get(k)!) > 0) latest.set(k, p.createdAt);
    }
    unset = Array.from(latest.entries()).filter(
      ([k, at]) => !has.has(k) && !isBeanArchived(metaByBean.get(k), { createdAt: at })
    ).length;
  }

  return NextResponse.json({ unpriced, unset });
}

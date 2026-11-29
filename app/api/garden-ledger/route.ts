import { get } from '@vercel/blob';
import { NextResponse } from 'next/server';
import type { BeanMetaStore } from '@/lib/types';
import type { GrinderProfiles } from '@/lib/grinder-calibration';
import { alignmentRecords, dripRecipeRecords, purchaseRecords } from '@/lib/blob-records';
import { dropStaleProfiles } from '@/lib/grinder-alignments';
import { createClient } from '@/lib/supabase/server';
import { requireGardenTab } from '@/lib/access/guard';

// 필터커피 장부 한 방 조회 — 화면이 따로 부르던 5개 API(발주·레시피·원두·그라인더·얼라인)를 요청 하나로 묶는다.
// 로그인·권한 확인 1회 + 서버 안에서 blob 병렬 읽기라 첫 로딩이 짧아진다(레시피 보드의 /api/garden-recipe-board 와 같은 방식).
// 각 원본 API 는 다른 화면이 그대로 쓴다 — 여기는 읽기 전용 묶음.
// 권한: 다섯 원본 조회가 공통으로 허용하는 탭(필터커피·대시보드)만 — 원본보다 넓지 않다.

async function readJson<T>(path: string): Promise<T | null> {
  const res = await get(path, { access: 'private', useCache: false });
  if (!res) return null;
  try {
    return JSON.parse(await new Response(res.stream).text()) as T;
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
  const denied = await requireGardenTab(supabase, user, ['recipes', 'dashboard']);
  if (denied) return denied;

  const [purchases, recipes, beans, grinders, alignments] = await Promise.all([
    purchaseRecords.readAll(),
    dripRecipeRecords.readAll(),
    readJson<BeanMetaStore>('data/garden-beans.json'),
    readJson<{ profiles: GrinderProfiles }>('data/garden-grinders.json'),
    alignmentRecords.readAll(),
  ]);

  return NextResponse.json({
    purchases,
    recipes,
    beans: beans?.beans ?? [],
    // 얼라인먼트 이후 측정만 유효 (/api/garden-grinders 와 같은 처리)
    grinderProfiles: dropStaleProfiles(grinders?.profiles ?? {}, alignments),
    alignments,
  });
}

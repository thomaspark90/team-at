import { APP_URL } from '@/lib/app-url';
import { NextResponse } from 'next/server';
import type { DripRecipe, DripRecipeSnapshot } from '@/lib/types';
import { dripRecipeRecords, purchaseRecords, type StoredDripRecipe } from '@/lib/blob-records';
import { beanKeyOf } from '@/lib/garden/lots';
import { createClient } from '@/lib/supabase/server';
import { logActivity } from '@/lib/finance/activity';
import { notifyGardenEvent } from '@/lib/notify';
import { readGardenTopics } from '@/lib/garden-notify-topics-server';
import { requireGardenTab } from '@/lib/access/guard';
import { afterResponse } from '@/lib/after-response';
import { STORES, type StoreId } from '@/lib/types';
import { sameRecipeSlot } from '@/lib/garden/recipe-store';
import { cleanBypass } from '@/lib/garden/bypass';
import { isBeanArchived } from '@/lib/garden/bean-groups';
import { storesNewlyShowingBean } from '@/lib/garden/bean-waiting';
import { holdBeanWaiting } from '@/lib/garden/bean-waiting-server';
import { get } from '@vercel/blob';
import { snapshotBeforeDelete } from '@/lib/garden/snapshots';
import type { BeanMetaStore } from '@/lib/types';

async function readBeanStore(): Promise<BeanMetaStore | null> {
  const res = await get('data/garden-beans.json', { access: 'private', useCache: false });
  if (!res) return null;
  try {
    return JSON.parse(await new Response(res.stream).text()) as BeanMetaStore;
  } catch {
    return null;
  }
}

// 기록별 blob 저장(lib/blob-records) — 레시피 1건 = 파일 1개라 서로 다른 레시피를
// 동시에 저장해도 유실이 없다. (같은 레시피 동시 수정은 여전히 마지막 저장이 이긴다)

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['recipes', 'dashboard', 'recommended', 'beancard', 'saleprice', 'pricing']);
    if (denied) return denied;
  }

  // 나비 배지용 경량 응답 — 레시피 미설정 원두 수 (발주 기록은 있는데 레시피가 하나도 없는 원두,
  // 작업 보드 '레시피 미설정 원두' 카드와 같은 기준)
  if (new URL(req.url).searchParams.get('scope') === 'unset-count') {
    const [purchases, recipes, beanStore] = await Promise.all([
      purchaseRecords.readAll(),
      dripRecipeRecords.readAll(),
      readBeanStore(),
    ]);
    const has = new Set(recipes.map((r) => r.beanKey));
    // 아카이브한 원두(재발주 전)는 미설정으로 세지 않는다 — 아카이브에서 레시피를 지운 경우
    const metaByBean = new Map((beanStore?.beans ?? []).map((b) => [b.beanKey, b]));
    const latest = new Map<string, string>();
    for (const p of purchases) {
      const k = beanKeyOf(p);
      if (!latest.has(k) || p.createdAt.localeCompare(latest.get(k)!) > 0) latest.set(k, p.createdAt);
    }
    const count = Array.from(latest.entries()).filter(
      ([k, at]) => !has.has(k) && !isBeanArchived(metaByBean.get(k), { createdAt: at })
    ).length;
    return NextResponse.json({ count });
  }

  return NextResponse.json(await dripRecipeRecords.readAll());
}

const brewTypeOf = (v: unknown) => (v === 'hot' ? 'hot' : 'ice') as 'ice' | 'hot';
// 지점 — 안 보내면 양재천(지점 분리 이전 클라이언트·기록 호환)
const storeOf = (v: unknown): StoreId => (v === 'pangyo' ? 'pangyo' : 'yangjae');
const storeShort = (s: StoreId) => STORES.find((x) => x.id === s)?.short ?? s;

// 레시피 저장(업서트): beanKey+brewType+store 기준 — { beanKey, brewType, store, bean, doseG, waterG, pours, tempC, grind, totalTime, notes }
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['recipes', 'dashboard']);
    if (denied) return denied;
  }

  const body = await req.json();
  if (!body.beanKey || !body.bean) {
    return NextResponse.json({ error: '원두 정보가 없습니다.' }, { status: 400 });
  }

  // 분쇄도(EK43 다이얼) 서버 검증 — 레시피 조절 범위(QUICK_FIELDS.mesh, 2.0~15.0, 0.1 단위)와 같다(2026-12-10 확장).
  // 구 기록 텍스트 파싱 오염('EK43'의 43 등) 같은 범위 밖 값이 영속되는 것을 막는다.
  let grindMesh: number | null = null;
  if (body.grindMesh != null && body.grindMesh !== '') {
    const m = Number(body.grindMesh);
    if (!Number.isFinite(m) || m < 2 || m > 15) {
      return NextResponse.json({ error: '분쇄도(mesh)는 2.0~15.0 범위의 숫자여야 합니다.' }, { status: 400 });
    }
    grindMesh = Math.round(m * 10) / 10;
  }

  const all = await dripRecipeRecords.readAll();
  const brewType = brewTypeOf(body.brewType);
  const store = storeOf(body.store);
  const recipe: DripRecipe = {
    beanKey: body.beanKey,
    brewType,
    // 양재천은 필드를 비워 둔다 — 기존 기록과 같은 모양(store 없음 = 양재천)
    ...(store === 'pangyo' ? { store } : {}),
    bean: body.bean,
    doseG: body.doseG ?? null,
    waterG: body.waterG ?? null,
    pours: Array.isArray(body.pours) && body.pours.length > 0 ? body.pours : null,
    bypassG: cleanBypass(body.bypassG),
    tempC: body.tempC ?? null,
    grind: body.grind ?? '',
    grindMesh,
    totalTime: body.totalTime ?? '',
    notes: body.notes ?? '',
    presetId: body.presetId ?? null,
    updatedAt: new Date().toISOString(),
    updatedBy: user.email ?? '',
    // 레시피 보드(공용 태블릿) 바로 수정 — 고른 스탭 이름을 함께 남긴다
    ...(typeof body.updatedByName === 'string' && body.updatedByName.trim()
      ? { updatedByName: body.updatedByName.trim().slice(0, 40) }
      : {}),
  };
  const prev = all.find((r) => sameRecipeSlot(r, recipe.beanKey, brewType, store));
  const isNew = !prev;
  recipe.id = prev?.id ?? crypto.randomUUID(); // 업서트 — 기존 기록의 id 를 이어받아 같은 파일에 덮어쓴다
  // 최초 등록 시점 보존 — 구 기록(createdAt 없음)은 이력 최초 저장 시각으로 백필
  recipe.createdAt = prev
    ? prev.createdAt ??
      (prev.history?.length ? prev.history[prev.history.length - 1].updatedAt : prev.updatedAt)
    : recipe.updatedAt;
  // 이전 버전을 이력으로 보관 (최신순, 최대 20개) — 판교 보정 이력은 스냅샷에서 제외
  if (prev) {
    const { beanKey: _k, brewType: _t, bean: _b, history: _h, pangyoMeshHistory: _ph, ...snap } = prev;
    recipe.history = [snap as DripRecipeSnapshot, ...(prev.history ?? [])].slice(0, 20);
  } else {
    recipe.history = [];
  }
  // 판교 수동 보정 유지 — 단, 양재천 기준 분쇄도가 바뀌면 보정이 낡은 값이 되므로 자동값으로 복귀.
  // 보정값은 양재천 레시피에만 있다(판교 레시피가 아직 없을 때 판교 화면이 쓰는 대체 표기).
  if (prev && store === 'yangjae') {
    const baseChanged = (prev.grindMesh ?? null) !== (recipe.grindMesh ?? null);
    if (baseChanged && prev.pangyoMesh != null) {
      recipe.pangyoMesh = null;
      recipe.pangyoMeshHistory = [
        {
          mesh: null,
          baseMesh: recipe.grindMesh ?? null,
          updatedAt: recipe.updatedAt,
          updatedBy: user.email ?? '',
          reason: `양재천 분쇄도 변경(${prev.grindMesh ?? '—'} → ${recipe.grindMesh ?? '—'})으로 자동값 복귀`,
        },
        ...(prev.pangyoMeshHistory ?? []),
      ].slice(0, 20);
    } else {
      recipe.pangyoMesh = prev.pangyoMesh ?? null;
      recipe.pangyoMeshHistory = prev.pangyoMeshHistory;
    }
  }
  await dripRecipeRecords.writeOne(recipe as StoredDripRecipe);

  // 레시피가 없던 원두(대기 중)는 레시피를 만들어도 판매 대기로 남는다 — [판매 시작]을 눌러야 라인업에 올라간다(2026-11-29).
  // 실패해도 레시피 저장은 유지(그 경우 예전처럼 판매 중으로 보이고, 보드에서 [대기]로 내릴 수 있다).
  try {
    await holdBeanWaiting(recipe.beanKey, recipe.bean, storesNewlyShowingBean(all, recipe), user.email ?? '');
  } catch (e) {
    console.error('판매 대기 유지 실패:', e);
  }

  // 담당자가 다시 레시피를 저장했으니 되돌리기 요청은 처리된 것으로 간주 — 걸려있던 원두만 클리어
  try {
    const flagged = (await purchaseRecords.readAll()).filter(
      (p) => beanKeyOf(p) === recipe.beanKey && p.recipeReview
    );
    for (const p of flagged) {
      p.recipeReview = undefined;
      await purchaseRecords.writeOne(p);
    }
  } catch (e) {
    console.error('recipeReview 클리어 실패:', e);
  }

  // 활동 기록·담당자 알림은 응답을 기다리게 하지 않는다 — 저장이 끝났으면 바로 응답하고 뒤에서 마저 보낸다 (lib/after-response)
  afterResponse('레시피 저장 기록·알림', async () => {
    await logActivity(
      supabase,
      user,
      isNew ? '가든서비스 레시피 등록' : '가든서비스 레시피 수정',
      `${recipe.bean} ${brewType.toUpperCase()} · ${storeShort(store)}` +
        (recipe.doseG != null && recipe.waterG != null
          ? ` · ${recipe.doseG}g : ${recipe.waterG}g`
          : '')
    );

    // 토픽 담당자 알림 (신규/수정) — 담당자 미지정 토픽은 발송 없음(옵트인). 실패해도 저장은 유지.
    try {
      const topics = await readGardenTopics();
      const emails = isNew ? topics.recipeNew : topics.recipeEdit;
      if (emails.length > 0) {
        const by = (user.email ?? '').split('@')[0];
        const summary =
          `${recipe.bean} ${brewType.toUpperCase()} · ${storeShort(store)}` +
          (recipe.doseG != null && recipe.waterG != null ? ` · ${recipe.doseG}g : ${recipe.waterG}g` : '') +
          (recipe.grindMesh != null ? ` · 분쇄도 ${recipe.grindMesh}` : '');
        await notifyGardenEvent(supabase, {
          emails,
          subject: `[레시피 ${isNew ? '등록' : '수정'}] ${recipe.bean} ${brewType.toUpperCase()}`,
          html: `
          <div style="font-family:sans-serif;font-size:14px;line-height:1.7">
            <p><strong>${isNew ? '신규 레시피가 등록됐어요' : '레시피가 수정됐어요'}</strong></p>
            <p>${summary}</p>
            ${by ? `<p>저장: ${by}</p>` : ''}
            <p><a href="${APP_URL}/garden/filtercoffee">필터커피 열기 →</a></p>
          </div>`,
          push: {
            title: `레시피 ${isNew ? '등록' : '수정'} · ${recipe.bean}`,
            body: `${summary}${by ? ` — ${by}` : ''}`,
            url: '/garden/filtercoffee',
          },
        });
      }
    } catch (e) {
      console.error('레시피 알림 실패:', e);
    }
  });
  return NextResponse.json(recipe);
}

export async function DELETE(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  {
    const denied = await requireGardenTab(supabase, user, ['recipes', 'dashboard']);
    if (denied) return denied;
  }

  const { beanKey, brewType: bt, store: st, all } = await req.json();
  // 아카이브 '기록 삭제' — 그 원두의 레시피 전부(ICE·HOT, 모든 지점)와 수정 이력. 발주 기록·추출 평가는 남긴다
  if (all === true) {
    if (!beanKey) return NextResponse.json({ error: '원두 정보가 없습니다.' }, { status: 400 });
    const targets = (await dripRecipeRecords.readAll()).filter((r) => r.beanKey === beanKey);
    // 지우기 직전 사본 — 필터커피 타임머신에서 되살린다(lib/garden/snapshots.ts). 사본이 안 남으면 지우지 않는다
    if (targets.length > 0) await snapshotBeforeDelete(targets, targets[0].bean);
    for (const r of targets) await dripRecipeRecords.deleteOne(r.id);
    await logActivity(supabase, user, '가든서비스 아카이브 기록 삭제', `${targets[0]?.bean ?? beanKey} · 레시피 ${targets.length}개`);
    return NextResponse.json({ ok: true, removed: targets.length });
  }
  const brewType = brewTypeOf(bt);
  const store = storeOf(st);
  const removed = (await dripRecipeRecords.readAll()).find((r) => sameRecipeSlot(r, beanKey, brewType, store));
  if (removed) await dripRecipeRecords.deleteOne(removed.id);
  await logActivity(
    supabase,
    user,
    '가든서비스 레시피 삭제',
    removed ? `${removed.bean} ${brewType.toUpperCase()} · ${storeShort(store)}` : null
  );
  return NextResponse.json({ ok: true });
}

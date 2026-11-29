import { get, put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import type { BeanMeta, BeanMetaStore, StoreId } from '@/lib/types';
import { STORES, STOCK_LEVELS, stockOf } from '@/lib/types';
import { createClient } from '@/lib/supabase/server';
import { logActivity } from '@/lib/finance/activity';
import { notifyBeanStockLow } from '@/lib/notify';
import { requireGardenTab } from '@/lib/access/guard';
import { afterResponse } from '@/lib/after-response';
import { applyArchive } from '@/lib/garden/bean-groups';

const DATA_PATH = 'data/garden-beans.json';

async function readStore(): Promise<BeanMetaStore> {
  const res = await get(DATA_PATH, { access: 'private', useCache: false });
  if (!res) return { beans: [] };
  const text = await new Response(res.stream).text();
  try {
    return JSON.parse(text) as BeanMetaStore;
  } catch {
    return { beans: [] };
  }
}

async function writeStore(store: BeanMetaStore) {
  await put(DATA_PATH, JSON.stringify(store), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });

  const store = await readStore();
  return NextResponse.json(store.beans);
}

const STORE_IDS = STORES.map((s) => s.id);

// 원두 메타 업서트: { beanKey, bean, tasting?, stockByStore?, soldoutStores?, archived? } — 안 보낸 필드는 기존 값 유지.
// stockByStore는 지점 단위 병합(한 지점만 보내도 됨). 노트도 없고 전 지점 재고 100%이고 보관도 아니면 엔트리 제거.
export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  const body = await req.json();
  {
    // 재고·테이스팅 변경은 대시보드에서만 이뤄진다 — 쓰기는 해당 탭 권한으로 엄격하게.
    // 보관(소진 → 필터 커피 아카이브)만 보내는 요청은 레시피 보드에서도 오므로 필터커피 권한도 허용.
    // 판매 대기(waiting)도 보드에서 오는 요청이라 같은 규칙
    const archiveOnly =
      (typeof body.archived === 'boolean' || body.waiting != null) &&
      body.tasting === undefined &&
      body.stockByStore == null &&
      body.soldoutStores == null;
    const denied = await requireGardenTab(supabase, user, archiveOnly ? ['dashboard', 'recipes'] : 'dashboard');
    if (denied) return denied;
  }

  if (!body.beanKey || !body.bean) {
    return NextResponse.json({ error: '원두 정보가 없습니다.' }, { status: 400 });
  }

  const store = await readStore();
  const prev = store.beans.find((b) => b.beanKey === body.beanKey);
  const tasting = body.tasting !== undefined ? String(body.tasting).trim() : prev?.tasting ?? '';
  // 노트를 한 번이라도 직접 저장하면(빈 값 포함) 발주 노트 대신 이 값을 쓴다 — 노트를 지운 상태도 유지되게
  const tastingEdited = body.tasting !== undefined ? true : prev?.tastingEdited ?? false;

  // 현재 재고(구버전 소진 기록 포함)에서 출발해 요청 값을 지점 단위로 병합
  const stockByStore: Partial<Record<StoreId, number>> = {};
  for (const id of STORE_IDS) stockByStore[id] = stockOf(prev, id);
  const prevStock = { ...stockByStore }; // 알림용 — 변경 전 재고 스냅샷
  const stockTouched = body.stockByStore != null && typeof body.stockByStore === 'object';
  if (stockTouched) {
    for (const id of STORE_IDS) {
      const v = Number(body.stockByStore[id]);
      if (body.stockByStore[id] != null && STOCK_LEVELS.includes(v)) stockByStore[id] = v;
    }
  } else if (Array.isArray(body.soldoutStores)) {
    // 구버전 클라이언트 호환 — 소진 배열이 오면 0%/100%로 반영
    for (const id of STORE_IDS) stockByStore[id] = body.soldoutStores.includes(id) ? 0 : 100;
  }

  // 보관 — true 면 지금 시각으로 보관, false 면 해제, 안 보내면 기존 값 유지
  const archiveTouched = typeof body.archived === 'boolean';
  // 품절은 지점별(2026-11-29) — { archived, store } 로 오면 그 지점만. store 없이 오면 두 지점 공통(장부 화면 · 새로 고침 전 옛 화면)
  const archiveStore: StoreId | undefined = STORE_IDS.includes(body.store) ? body.store : undefined;
  const { archivedAt, archivedByStore } = archiveTouched
    ? applyArchive(prev, body.archived, archiveStore, new Date().toISOString())
    : { archivedAt: prev?.archivedAt ?? null, archivedByStore: prev?.archivedByStore ?? {} };
  const anyArchived = !!archivedAt || Object.keys(archivedByStore).length > 0;

  // 판매 대기 — { waiting: { store, on } } 로 지점 하나씩 켜고 끈다. 안 보내면 기존 값 유지
  const waitingTouched = body.waiting != null && STORE_IDS.includes(body.waiting.store);
  let waitingStores: StoreId[] = (prev?.waitingStores ?? []).filter((s) => STORE_IDS.includes(s));
  if (waitingTouched) {
    const st = body.waiting.store as StoreId;
    waitingStores = body.waiting.on ? Array.from(new Set([...waitingStores, st])) : waitingStores.filter((s) => s !== st);
  }

  const allFull = STORE_IDS.every((id) => stockByStore[id] === 100);
  const rest = store.beans.filter((b) => b.beanKey !== body.beanKey);
  if (tasting || tastingEdited || !allFull || anyArchived || waitingStores.length > 0) {
    const meta: BeanMeta = {
      beanKey: body.beanKey,
      bean: body.bean,
      tasting,
      tastingEdited,
      waitingStores,
      stockByStore,
      // 구버전 호환 — 재고 0% 지점을 소진으로 함께 기록
      soldoutStores: STORE_IDS.filter((id) => stockByStore[id] === 0),
      archivedAt,
      ...(Object.keys(archivedByStore).length > 0 ? { archivedByStore } : {}),
      updatedAt: new Date().toISOString(),
      updatedBy: user.email ?? '',
    };
    store.beans = [...rest, meta];
  } else {
    store.beans = rest;
  }
  await writeStore(store);
  const stockChanged = stockTouched || Array.isArray(body.soldoutStores);
  const stockLabel = STORES.map((s) => `${s.short} ${stockByStore[s.id]}%`).join(' · ');
  // 활동 기록·재고 알림은 응답을 기다리게 하지 않는다 — 저장이 끝났으면 바로 응답 (lib/after-response)
  afterResponse('원두 메타 기록·알림', async () => {
    await logActivity(
      supabase,
      user,
      waitingTouched
        ? body.waiting.on
          ? `가든서비스 원두 판매 대기 · ${STORES.find((s) => s.id === body.waiting.store)?.short}`
          : `가든서비스 원두 판매 시작 · ${STORES.find((s) => s.id === body.waiting.store)?.short}`
        : archiveTouched
        ? body.archived
          ? `가든서비스 원두 보관${archiveStore ? ` · ${STORES.find((s) => s.id === archiveStore)?.short}` : ''}`
          : `가든서비스 원두 보관 해제${archiveStore ? ` · ${STORES.find((s) => s.id === archiveStore)?.short}` : ''}`
        : stockChanged
        ? '가든서비스 원두 재고량 변경'
        : tasting
          ? '가든서비스 테이스팅 노트 저장'
          : '가든서비스 테이스팅 노트 삭제',
      stockChanged && !archiveTouched && !waitingTouched ? `${body.bean} · ${stockLabel}` : body.bean
    );

    // 재고가 20% 또는 0%로 '내려간' 지점 → 지정 수신자에게 이메일+웹푸시 (실패해도 저장은 유지)
    const alerts = STORES.filter((s) => {
      const now = stockByStore[s.id] ?? 100;
      const before = prevStock[s.id] ?? 100;
      return (now === 20 || now === 0) && now < before;
    }).map((s) => ({ storeLabel: s.label, level: stockByStore[s.id]! }));
    if (alerts.length > 0) {
      try {
        await notifyBeanStockLow(supabase, { bean: body.bean, alerts, byEmail: user.email ?? '' });
      } catch (e) {
        console.error('원두 재고 알림 실패:', e);
      }
    }
  });

  return NextResponse.json({ ok: true });
}

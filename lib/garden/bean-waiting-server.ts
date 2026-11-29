// 서버 전용 — 원두가 그 지점에서 '대기 중'(판매 전)인지 · 대기로 묶어 두기. 클라이언트에서 import 금지.
import { get, put } from '@vercel/blob';
import type { BeanMetaStore, StoreId } from '@/lib/types';
import { addWaitingStores } from '@/lib/garden/bean-waiting';

const DATA_PATH = 'data/garden-beans.json'; // 원두 메타(노트 · 재고 · 아카이브 · 판매 대기 지점) — 쓰기는 /api/garden-beans

/** 대기 중이면 true. 메타를 못 읽으면 false(판매 중으로 본다) — 평가 저장을 막지 않는다. */
export async function isBeanWaiting(beanKey: string, store: StoreId): Promise<boolean> {
  try {
    const res = await get(DATA_PATH, { access: 'private', useCache: false });
    if (!res) return false;
    const j = JSON.parse(await new Response(res.stream).text()) as BeanMetaStore;
    return !!j.beans?.find((b) => b.beanKey === beanKey)?.waitingStores?.includes(store);
  } catch {
    return false;
  }
}

/** 원두를 그 지점들에서 판매 대기로 둔다 — 레시피를 처음 만든 원두가 [판매 시작] 전에 라인업에 올라가지 않게(판정은 bean-waiting). */
export async function holdBeanWaiting(beanKey: string, bean: string, stores: StoreId[], by: string): Promise<void> {
  if (stores.length === 0) return;
  const res = await get(DATA_PATH, { access: 'private', useCache: false });
  // 파일이 있는데 못 읽은 경우에는 쓰지 않는다 — 빈 목록으로 덮어쓰면 다른 원두의 노트 · 재고가 사라진다
  const store: BeanMetaStore = res ? (JSON.parse(await new Response(res.stream).text()) as BeanMetaStore) : { beans: [] };
  store.beans = addWaitingStores(store.beans ?? [], beanKey, bean, stores, by);
  await put(DATA_PATH, JSON.stringify(store), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

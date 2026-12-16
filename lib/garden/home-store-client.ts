'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { kstToday } from '@/lib/teaching/kst';
import type { StoreId } from '@/lib/types';

// 먼저 보여 줄 지점으로 화면 맞추기 (2026-11-29 대표 지시, 2026-12-16 공용 기기 · 근무표 기준 추가).
// 지점 선택은 원래 기기에 남긴 값(localStorage 'garden-board-store')이나 화면마다 정한 기본값만 따라,
// 판교점 태블릿 · 직원에게 양재천 화면이 먼저 떴다 — 그 상태로 판매 시작 · 품절 같은 조작을 하게 된다.
// 공용 기기는 그 기기의 지점, 직원은 오늘 근무 지점으로 화면을 열 때마다 맞춘다(판정 순서는 lib/garden/home-store).
// (화면 안에서 다른 지점으로 바꿔 보는 것은 그대로 되지만, 다시 열면 내 지점으로 돌아온다.)
// 정할 근거가 없는 계정은 서버가 null 을 주므로 아무것도 바꾸지 않는다.

export const BOARD_STORE_KEY = 'garden-board-store';
const WAIT_MS = 3000; // 응답이 늦으면 기본 지점으로 연다 — 화면이 멈춰 있지 않게

let cached: { day: string; value: Promise<StoreId | null> } | null = null;

/** 먼저 보여 줄 지점 — 하루에 한 번만 묻는다(켜 둔 채 날이 바뀌면 다시). 실패는 기억하지 않는다 */
export function fetchHomeStore(): Promise<StoreId | null> {
  const day = kstToday();
  if (cached?.day === day) return cached.value;
  const ask = fetch('/api/account/home-store', { cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  });
  const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), WAIT_MS));
  const entry = {
    day,
    value: Promise.race([ask, late])
      .then((d) => (d?.store === 'pangyo' || d?.store === 'yangjae' ? (d.store as StoreId) : null))
      .catch(() => {
        if (cached === entry) cached = null;
        return null;
      }),
  };
  cached = entry;
  return entry.value;
}

/** 로그아웃 — 같은 기기에서 다른 계정으로 들어올 때 앞 사람의 지점이 남지 않게 */
export const forgetHomeStore = () => {
  cached = null;
};

/** 화면이 열릴 때 먼저 보여 줄 지점이 있으면 apply(지점) — 기기에 남은 선택보다 앞선다 */
export function useHomeStore(apply: (store: StoreId) => void) {
  useEffect(() => {
    let off = false;
    fetchHomeStore().then((s) => {
      if (!s || off) return;
      try {
        localStorage.setItem(BOARD_STORE_KEY, s);
      } catch {
        /* 저장소 접근 불가 — 화면만 맞춘다 */
      }
      apply(s);
    });
    return () => {
      off = true;
    };
    // apply 는 setState — 처음 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * 지점 하나를 고르는 화면의 상태 — 먼저 보여 줄 지점, 없으면 fallback.
 * ready 가 되기 전에는 내용을 그리지(불러오지) 않는다 — 다른 지점이 잠깐 떴다 바뀌지 않게.
 * 기다리는 동안 직접 고른 지점은 덮지 않는다.
 */
export function useInitialStore(fallback: StoreId): { store: StoreId; setStore: (s: StoreId) => void; ready: boolean } {
  const [store, set] = useState<StoreId>(fallback);
  const [ready, setReady] = useState(false);
  const touched = useRef(false);
  useEffect(() => {
    let off = false;
    fetchHomeStore().then((s) => {
      if (off) return;
      if (s && !touched.current) set(s);
      setReady(true);
    });
    return () => {
      off = true;
    };
  }, []);
  const setStore = useCallback((s: StoreId) => {
    touched.current = true;
    set(s);
  }, []);
  return { store, setStore, ready };
}

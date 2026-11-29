'use client';

import { useEffect } from 'react';
import type { StoreId } from '@/lib/types';

// 내 근무 지점으로 화면 맞추기 (2026-11-29 대표 지시).
// 지점 선택은 원래 기기에 남긴 값(localStorage 'garden-board-store')만 따랐고 기본이 양재천이라,
// 판교점 직원이 자기 휴대폰으로 들어오면 양재천 화면이 먼저 떴다 — 그 상태로 판매 시작 · 품절 같은 조작을 하게 된다.
// 직원 명부에 지점이 하나만 배정된 계정은, 화면을 열 때마다 그 지점으로 맞추고 기기 값도 그 지점으로 고쳐 둔다.
// (화면 안에서 다른 지점으로 바꿔 보는 것은 그대로 되지만, 다시 열면 내 지점으로 돌아온다.)
// 대표 · 두 지점 겸직 · 프로필 없는 계정은 서버가 null 을 주므로 아무것도 바꾸지 않는다.

export const BOARD_STORE_KEY = 'garden-board-store';

let loading: Promise<StoreId | null> | null = null;

/** 내 근무 지점(하나만 배정된 경우) — 페이지를 새로 열기 전까지 한 번만 묻는다 */
export function fetchHomeStore(): Promise<StoreId | null> {
  if (!loading) {
    loading = fetch('/api/account/home-store', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d?.store === 'pangyo' || d?.store === 'yangjae' ? (d.store as StoreId) : null))
      .catch(() => null);
  }
  return loading;
}

/** 화면이 열릴 때 내 근무 지점이 있으면 apply(지점) — 기기에 남은 선택보다 앞선다 */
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

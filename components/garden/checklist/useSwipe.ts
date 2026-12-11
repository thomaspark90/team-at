'use client';

import { useRef, type TouchEvent } from 'react';

// 좌우 밀기(2026-12-11) — 체크리스트 카테고리를 넘긴다. 세로 스크롤과 헷갈리지 않게 가로로 충분히, 세로보다 뚜렷이 움직였을 때만.
// 글자를 적는 중(입력칸)에는 반응하지 않는다.

const MIN_X = 56; // px
const RATIO = 1.6; // 가로 이동이 세로의 이 배수 이상

export function useSwipe(onSwipe: (dir: 'next' | 'prev') => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const el = e.target as HTMLElement;
      if (e.touches.length !== 1 || el.closest('input, textarea, select')) return void (start.current = null);
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e: TouchEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x;
      const dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) < MIN_X || Math.abs(dx) < Math.abs(dy) * RATIO) return;
      onSwipe(dx < 0 ? 'next' : 'prev'); // 왼쪽으로 밀면 다음 카테고리
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}

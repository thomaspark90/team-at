'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

// 근무표 표 위 「⋯」 더 보기(2026-12-29 대표 선택 · 화면 다시 짜기 2안) — 매일 쓰지 않는 것(내보내기 · 계획 채우기 · 배포 취소)을 한곳에 모은다.
// 메뉴 줄이 여는 창(주 템플릿 · 고정 패턴 · 이미지 확인)은 메뉴 안에 그려지므로, 창이 떠 있는 동안 메뉴를 닫지 않는다(창 안을 눌러도 메뉴 안으로 친다).
// 창과 같은 z-50 — 하단 고정 버튼(z-40)이 창 위로 올라오지 않게.
export const MENU_ITEM = 'block w-full rounded-md px-3.5 py-2.5 text-left text-body text-foreground no-underline hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-40';

export function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="m-0 px-3.5 pb-1 pt-3 text-caption text-muted-foreground">{children}</p>;
}

export default function BoardMenu({ children }: { children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="더 보기" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="-mr-2.5 flex h-10 w-10 items-center justify-center rounded-full text-title leading-none text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground">
        ⋯
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-50 w-[300px] rounded-sheet bg-popover p-2 shadow-float">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

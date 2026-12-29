'use client';

import { useState, type ReactNode } from 'react';
import Chevron from '@/components/garden/checklist/Chevron';

// 필터커피 맨 윗줄의 도구 링크 묶음(추출 평가 · 담당자 · 백업 · 분쇄도 측정 · 원두카드).
// 좁은 화면(1024px 미만)에서는 지점 탭 줄 오른쪽 끝의 「도구」 하나로 접고, 누르면 아래로 한 줄씩 펼친다
// (2026-12-29 대표 결정 — 시안 1안. 링크 여섯이 두 줄로 늘어서 복잡했다). 넓은 화면은 전처럼 탭 오른쪽에 나란히.
// 모양은 globals.css 의 .fc-tools.
export default function FilterTools({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`fc-txt fc-tools-btn text-caption ${open ? 'on' : ''}`}
      >
        도구 <Chevron open={open} />
      </button>
      <div className={`fc-tools ${open ? 'open' : ''}`}>{children}</div>
    </>
  );
}

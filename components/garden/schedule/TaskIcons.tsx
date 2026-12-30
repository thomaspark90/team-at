// 홈 「업무」 줄의 버튼 아이콘(2026-12-30 대표 선택 · 시안 4안) — 글자 앞 15px 선 아이콘. 색은 글자색을 따른다.
const BASE = { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

export const CheckIcon = () => (
  <svg {...BASE} className="shrink-0">
    <path d="M3 8.5l3.2 3.2L13 5" />
  </svg>
);

/** spinning — 반영 중일 때 돈다 */
export const RefreshIcon = ({ spinning = false }: { spinning?: boolean }) => (
  <svg {...BASE} className={`shrink-0${spinning ? ' animate-spin' : ''}`}>
    <path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.75" />
    <path d="M13.3 2.6v2.9h-2.9" />
  </svg>
);

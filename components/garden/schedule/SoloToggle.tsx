'use client';

// 「내 스케줄」에 딸린 가리기 버튼(2026-12-31 대표 선택 · 시안 1안 — 떠 있는 바 안, 「전체 보기」 옆).
// 「내 스케줄」을 켠 동안만 보인다. 끄면(기본) 다른 사람 줄이 흐려지기만 하고, 켜면 아예 사라져 내 줄만 남는다.
// 가리는 일은 페이지가 한다(사람 줄의 data-staff) — soloStyle 이 그 규칙이다.

/** 다른 사람 줄을 가리는 규칙 — 이 화면에 내 줄이 하나도 없으면 가리지 않는다(:has). */
export const soloStyle = (focus: number) => `body:has([data-staff="${focus}"]) [data-staff]:not([data-staff="${focus}"]) { display: none !important; }`;

export default function SoloToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const label = on ? '다른 사람 스케줄 보이기' : '다른 사람 스케줄 가리기';
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} className="ta-fab-sub !w-10 !px-0" onClick={onToggle}>
      <svg aria-hidden viewBox="0 0 16 16" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8s-2.4 4.5-6.5 4.5S1.5 8 1.5 8Z" />
        <circle cx="8" cy="8" r="2" />
        {on && <path d="M2.5 2.5l11 11" />}
      </svg>
    </button>
  );
}

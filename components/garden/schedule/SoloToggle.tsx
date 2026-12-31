'use client';

// 「내 스케줄」에 딸린 가리기 버튼(2026-12-31 대표 선택 · 시안 1안 — 떠 있는 바 안, 「전체 보기」 옆).
// 「내 스케줄」을 켠 동안만 보인다. 끄면(기본) 다른 사람 줄이 흐려지기만 하고, 켜면 아예 사라져 내 줄만 남는다.
// 가리는 일은 페이지가 한다(사람 줄의 data-staff) — soloStyle 이 그 규칙이다.

/** 다른 사람 줄을 가리는 규칙 — 이 화면에 내 줄이 하나도 없으면 가리지 않는다(:has). */
// 월 보기 칸은 조 묶음 · 다른 지점 · 휴가 줄 사이에 틈(margin-top)을 둔다. 가린 줄의 틈이 남으면 날마다 내 줄 높이가 달라지므로(2026-12-31 대표 제보) 가리는 동안에는 틈을 없애 모든 날의 내 줄을 같은 높이에 둔다.
export const soloStyle = (focus: number) => {
  const on = `body:has([data-staff="${focus}"])`;
  return `${on} [data-staff]:not([data-staff="${focus}"]) { display: none !important; } ${on} [data-crew-group], ${on} [data-staff="${focus}"] { margin-top: 0 !important; }`;
};

export default function SoloToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const label = on ? '다른 사람 스케줄 보이기' : '다른 사람 스케줄 가리기';
  return (
    <button type="button" aria-pressed={on} aria-label={label} title={label} className="ta-fab-sub !w-10 !px-0" onClick={onToggle}>
      <svg aria-hidden viewBox="0 0 16 16" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        {/* 접기 아이콘(2026-12-31 대표 선택 · 아이콘 E) — 끄면 가운데로 모이는 화살표(누르면 접힌다), 켜면 바깥으로 벌어지는 화살표(누르면 펼쳐진다) */}
        {on ? <path d="M8 6.5v-5M6 3.5l2-2 2 2M8 9.5v5M6 12.5l2 2 2-2M2.5 8h11" /> : <path d="M8 1.5v4M6 3.5l2 2 2-2M8 14.5v-4M6 12.5l2-2 2 2M2.5 8h11" />}
      </svg>
    </button>
  );
}

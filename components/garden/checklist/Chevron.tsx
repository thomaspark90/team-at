// 펼침 표시 — 닫혀 있으면 아래 화살표, 열려 있으면 위 화살표(2026-12-11: 「›」와 「접기」 글자 대신 하나로 통일).
export default function Chevron({ open = false, className = '' }: { open?: boolean; className?: string }) {
  return (
    <svg aria-hidden width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" className={`inline-block shrink-0 ${className}`}>
      <path d={open ? 'M3.5 10.5 8 6l4.5 4.5' : 'M3.5 6 8 10.5 12.5 6'} />
    </svg>
  );
}

import Link from 'next/link';

// 세부 페이지 닫기(2026-12-11 대표 지시) — 메인 화면에서 들어온 세부 페이지는 제목 줄 오른쪽 위의 둥근 × 하나로 돌아간다.
// 「‹ ○○로」 글자 링크를 대신한다. label 은 화면에 보이지 않는 이름(어디로 돌아가는지) — 스크린리더·툴팁용.
const CLS = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted/60 text-foreground transition-colors hover:bg-muted';
// plain — 동그라미 배경 없이 회색 가는 선만(2026-12-11 체크리스트 설정: 옆의 글자 드롭다운과 무게를 맞춘다)
const PLAIN = 'flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground';
const x = (w: number) => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round">
    <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
  </svg>
);
const X = x(1.8);

/** 같은 모양의 버튼 — 주소가 아니라 화면 안 상태로 닫는 전체 화면(추출 화면 등)용 */
export function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={CLS} style={{ border: 0, padding: 0, cursor: 'pointer' }}>
      {X}
    </button>
  );
}

export default function CloseLink({ href, label, plain = false }: { href: string; label: string; plain?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={plain ? PLAIN : CLS}
    >
      {plain ? x(1.4) : X}
    </Link>
  );
}

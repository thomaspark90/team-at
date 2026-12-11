import Link from 'next/link';

// 세부 페이지 닫기(2026-12-11 대표 지시) — 메인 화면에서 들어온 세부 페이지는 제목 줄 오른쪽 위의 둥근 × 하나로 돌아간다.
// 「‹ ○○로」 글자 링크를 대신한다. label 은 화면에 보이지 않는 이름(어디로 돌아가는지) — 스크린리더·툴팁용.
export default function CloseLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted/60 text-foreground transition-colors hover:bg-muted"
    >
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
      </svg>
    </Link>
  );
}

'use client';

// 본문 인용 번호 — 누르면 접힌 출처 목록을 펼치고 그 항목으로 이동한다(추출 이론 · 원두 이해와 같은 방식).
const openSources = () => document.getElementById('roast-sources')?.setAttribute('open', '');

export default function RoastCite({ n }: { n: number }) {
  return (
    <a href={`#roast-src-${n}`} onClick={openSources} className="whitespace-nowrap text-caption text-muted-foreground hover:text-foreground">
      [{n}]
    </a>
  );
}

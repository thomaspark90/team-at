'use client';

import { useEffect, useState } from 'react';

// 교육 자료 화면의 번호 목차(2026-12-18 시안 A) — 전역 바(44px) 아래에 붙어 다니고, 지금 읽는 섹션이 진해진다.
// 접힌 섹션(<details>)으로 가는 링크는 눌렀을 때 펼친다(용어 풀이 · 출처).
export default function GuideSectionNav({ sections }: { sections: { id: string; label: string }[] }) {
  const [on, setOn] = useState(sections[0]?.id);
  const key = sections.map((s) => s.id).join();
  useEffect(() => {
    const spy = () => {
      let cur = sections[0]?.id;
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top < 160) cur = s.id;
      }
      // 맨 아래까지 내리면 짧은 마지막 섹션(출처)이 기준선에 못 닿으므로 마지막으로 친다.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = sections[sections.length - 1]?.id;
      setOn(cur);
    };
    spy();
    window.addEventListener('scroll', spy, { passive: true });
    return () => window.removeEventListener('scroll', spy);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLDetailsElement) el.open = true;
  };
  return (
    <nav
      aria-label="섹션 바로가기"
      className="sticky top-11 z-20 mb-12 flex gap-5 overflow-x-auto whitespace-nowrap border-b border-line bg-background/90 py-2.5 backdrop-blur [scrollbar-width:none] sm:mb-16 print:hidden"
    >
      {sections.map((s, i) => (
        <a key={s.id} href={`#${s.id}`} onClick={() => open(s.id)} aria-current={on === s.id ? 'location' : undefined} className={`fc-txt inline-flex min-h-10 items-center text-body ${on === s.id ? 'on' : ''}`}>
          <span className="tabular mr-1.5 text-caption font-normal">{String(i + 1).padStart(2, '0')}</span>
          {s.label}
        </a>
      ))}
    </nav>
  );
}

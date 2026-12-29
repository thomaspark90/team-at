import type { ReactNode } from 'react';
import GuideSectionNav from './GuideSectionNav';

// 교육 자료 화면(추출 이론 · 원두 이해 · 로스팅 · 추천 레시피)의 공통 머리.
// 2026-12-18 대표 선택(시안 「A 의 번호 목차 + C 의 요약 면」): 맨 위 요약 면 하나(제목 + 한 줄 + 숫자) + 붙어 다니는 번호 목차.
// facts 는 라벨 + 값 묶음(묶음 2 · 출처 37 같은 것). 없으면 그리지 않는다.
export default function GuideHead({
  title,
  lead,
  sections,
  facts,
}: {
  title: string;
  lead: ReactNode;
  sections?: { id: string; label: string }[];
  facts?: { label: string; value: ReactNode }[];
}) {
  const hasNav = !!sections && sections.length > 0;
  return (
    <>
      <header className={`ta-surface ${hasNav ? 'mb-6' : 'mb-12 sm:mb-16'}`}>
        <p className="m-0 text-caption text-muted-foreground">교육 자료</p>
        <h1 className="m-0 mt-1 text-display">{title}</h1>
        <div className="ta-prose mt-3 text-body">{lead}</div>
        {facts && facts.length > 0 && (
          <dl className="m-0 mt-5 flex gap-6">
            {facts.map((f) => (
              <div key={f.label}>
                <dt className="text-caption text-muted-foreground">{f.label}</dt>
                <dd className="tabular m-0 text-title">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {hasNav && <GuideSectionNav sections={sections!} />}
    </>
  );
}

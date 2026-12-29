import PageShell from '@/components/PageShell';
import GardenNav from '@/components/garden/GardenNav';
import EducationTabs from '@/components/garden/EducationTabs';
import GuideHead from '@/components/garden/GuideHead';
import { RoastBlocks, RoastSourceList } from '@/components/garden/roasting/RoastBlocks';
import { ROAST_SECTIONS, ROAST_SOURCES } from '@/lib/garden/roasting/content';
import { ROAST_FIGURES } from '@/lib/garden/roasting/figures';

// 로스팅 — 스탭 교육·현장 참고용(2026-12-18). 로스터 구조(열원·드럼)와 구조별 향미 경향.
// 본문은 lib/garden/roasting/content.ts, 그림은 figures.ts. 그림 문자열이 커서 서버 컴포넌트로 둔다(브라우저 JS 에 싣지 않는다).
export const metadata = { title: '로스팅' };

export default function GardenRoastingPage() {
  return (
    <PageShell nav={<GardenNav />}>
      <EducationTabs />
      <GuideHead
        title="로스팅"
        lead="로스터 구조는 맛을 정하지 않는다. 어떤 프로파일을 하기 쉬운지를 정한다."
        sections={[...ROAST_SECTIONS.map((s) => ({ id: s.id, label: s.title })), { id: 'roast-sources', label: '출처' }]}
        facts={[
          { label: '묶음', value: ROAST_SECTIONS.length },
          { label: '그림', value: ROAST_FIGURES.length },
          { label: '출처', value: ROAST_SOURCES.length },
        ]}
      />
      <div className="space-y-16 pb-10 sm:space-y-24 sm:pb-20">
        {ROAST_SECTIONS.map((s) => (
          <section key={s.id} id={s.id} className="ta-panel scroll-mt-28">
            <h2 className="m-0 mb-3 text-title">{s.title}</h2>
            <RoastBlocks blocks={s.blocks} />
          </section>
        ))}
        <details id="roast-sources" className="ta-panel group scroll-mt-28">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
            <h2 className="m-0 text-title">출처</h2>
            <span className="text-caption text-muted-foreground">{ROAST_SOURCES.length}건</span>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="text-muted-foreground transition-transform group-open:rotate-180">
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </summary>
          <div className="mt-3">
            <RoastSourceList />
            <p className="ta-prose mb-0 mt-2 text-caption text-muted-foreground">
              구조별 향미 경향은 대부분 실무자·판매사 의견입니다. 일부 논문은 초록만 확인했습니다. 조사일 2026-12-18.
            </p>
          </div>
        </details>
      </div>
    </PageShell>
  );
}

'use client';

import type { BrewType, DripRecipe, StoreId } from '@/lib/types';
import { honorific } from '@/lib/staff/names';
import { brewOnStyle } from '@/lib/garden/brew-colors';
import { EDIT_SUGGEST_MIN } from '@/lib/garden/brew-feedback';
import type { BrewView } from '@/lib/garden/brew-view';
import BrewRecipe from './BrewRecipe';
import { CloseButton } from '@/components/nav/CloseLink';

// 추출 화면 — 이름을 누르고 들어오면 그 원두의 레시피가 화면 전체에 크게 뜬다(2026-11-25 대표 결정).
// 위쪽에 누가 추출 중인지, HOT · ICE 는 여기서 고른다(기본 HOT). 타이머 없음(저울 타이머 사용).
// 대기 중(판매 전) 원두는 연습 — 이름 옆에 「연습」 표시, 버튼은 [연습 끝 · 평가 남기기](2026-11-26).
// 지금 레시피에 수정 의견이 2건 이상 쌓인 타입은 HOT · ICE 위에 작은 말풍선 「수정 제안」(2026-11-26) — 누르면 의견 · 레시피 수정.
// 윗줄 [＋ 함께 내리기] — 두 잔을 같이 내릴 때 원두를 하나 더 골라 두 잔 나란히 화면(DualBrewScreen)으로(2026-11-29). 레시피 본문은 BrewRecipe 와 같이 쓴다.
// 나가는 길은 [추출 끝 · 평가 남기기] — 평가 없이 닫는 버튼은 두지 않는다. 잘못 눌러 들어온 경우만 오른쪽 위 ×(라인업으로).

const BREW_TYPES: BrewType[] = ['hot', 'ice'];
const plainBtn: React.CSSProperties = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' };

export default function BrewScreen({
  bean,
  tasting,
  store,
  staff,
  view,
  onView,
  onSetTimes,
  practice = false,
  bt,
  onBtChange,
  recipes,
  fallback,
  storeMesh,
  opinionCount,
  suggest = {},
  onSuggest,
  isMobile,
  headerExtra,
  onBack,
  onEdit,
  onFinish,
}: {
  bean: string;
  tasting: string;
  store: StoreId;
  staff: string; // 들어올 때 고른 이름
  view: BrewView; // 푸어 시간축 보기 — 이 기기의 설정
  onView: (v: BrewView) => void;
  onSetTimes: () => void; // 푸어 시각 정하기 창 열기
  practice?: boolean; // 대기 중(판매 전) 원두 — 레시피 세팅 · 연습 추출
  bt: BrewType;
  onBtChange: (bt: BrewType) => void;
  recipes: Record<BrewType, DripRecipe | null>; // 저장된 레시피만 — 없는 타입은 고를 수 없다
  fallback: Partial<Record<BrewType, boolean>>; // 판교 화면에서 양재천 레시피를 대신 보여주는 타입
  storeMesh: (r: DripRecipe) => { text: string | null; value: number | null };
  opinionCount: number; // 이 레시피 버전에 쌓인 의견 수
  suggest?: Partial<Record<BrewType, number>>; // 타입별 수정 의견 수(지금 레시피 버전) — 기준(2건) 이상이면 그 타입 위에 「수정 제안」 말풍선
  onSuggest?: (bt: BrewType) => void; // 말풍선을 누르면 그 타입의 의견 · 레시피 수정으로
  isMobile: boolean;
  headerExtra?: React.ReactNode; // 윗줄 HOT · ICE 옆 — [＋ 함께 내리기](PairPicker)
  onBack: () => void;
  onEdit: () => void; // 의견 · 레시피 수정
  onFinish: () => void; // 추출 끝 · 평가 남기기
}) {
  const r = recipes[bt];
  if (!r) return null;
  const mesh = storeMesh(r);
  const pad = isMobile ? 16 : 28;
  const bubbleOn = (t: BrewType) => !!recipes[t] && (suggest[t] ?? 0) >= EDIT_SUGGEST_MIN;
  const anyBubble = BREW_TYPES.some(bubbleOn); // 말풍선이 뜰 때만 윗줄을 그만큼 높인다
  return (
    <div className="bg-background text-foreground" style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          flexWrap: isMobile ? 'wrap' : 'nowrap',
          columnGap: 16,
          rowGap: 10,
          padding: `${anyBubble ? 38 : 14}px ${pad}px 14px`,
        }}
      >
        <h1
          className="text-title font-medium"
          // 휴대폰은 원두명을 둘째 줄로 — [＋ 함께 내리기]가 있으면 그 줄 오른쪽에 버튼 자리를 남긴다
          style={{ margin: 0, flex: isMobile ? (headerExtra ? '1 0 calc(100% - 56px)' : '1 0 100%') : 1, order: isMobile ? 3 : 0, minWidth: 0, lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}
        >
          {bean}
        </h1>
        {isMobile && <span style={{ flex: 1 }} />}
        <div className="ta-seg" style={{ flexShrink: 0 }}>
          {BREW_TYPES.map((t) => (
            <button
              key={t}
              onClick={() => onBtChange(t)}
              disabled={!recipes[t]}
              className={`ta-seg-item ${t === bt ? 'ta-seg-on' : ''} disabled:cursor-default disabled:opacity-30`}
              style={{ position: 'relative', minWidth: 64, ...(t === bt ? brewOnStyle(t) : {}) }}
              title={recipes[t] ? undefined : `${t.toUpperCase()} 레시피 없음`}
            >
              {t.toUpperCase()}
              {/* 수정 제안 — 이 레시피 버전에 수정 의견이 2건 이상 쌓였다(2026-11-26 대표 지시). 누르면 그 타입의 의견 · 레시피 수정으로 */}
              {bubbleOn(t) && (
                <span
                  className="fc-bubble text-caption"
                  title={`수정 의견 ${suggest[t]}건 — 눌러서 의견 · 레시피 수정으로`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSuggest?.(t);
                  }}
                >
                  수정 제안
                </span>
              )}
            </button>
          ))}
        </div>
        {headerExtra && <div style={{ flexShrink: 0, order: isMobile ? 4 : 0 }}>{headerExtra}</div>}
        {practice && (
          <span className="fc-practice text-caption" title="대기 중(판매 전) 원두 — 레시피 세팅 · 연습 추출">
            연습
          </span>
        )}
        <span
          className="rounded-full bg-primary text-body font-medium text-primary-foreground"
          style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', height: 36, padding: '0 16px', whiteSpace: 'nowrap' }}
          title="추출하는 사람"
        >
          {honorific(staff)}
        </span>
        {/* 닫기 — 오른쪽 위 둥근 ×(2026-12-11 세부 화면 공통). 평가 없이 라인업으로 돌아간다 */}
        <CloseButton onClick={onBack} label="라인업으로 돌아가기" />
      </header>

      {/* 안쪽 칸이 남은 높이를 채워야 노트가 빈 공간 정중앙에 온다(BrewRecipe) */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: `0 ${pad}px 24px`, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: '1 0 auto', width: '100%', maxWidth: 920, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: isMobile ? 24 : 28 }}>
          <BrewRecipe r={r} tasting={tasting} meshText={mesh.text} fallback={!!fallback[bt]} narrow={isMobile} view={view} onView={onView} onSetTimes={onSetTimes} />
        </div>
      </div>

      {/* 아래 고정 줄 — 왼쪽 글자 버튼(의견 · 레시피 수정), 오른쪽이 이 화면의 주 버튼 */}
      <footer
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: `14px ${pad}px calc(14px + env(safe-area-inset-bottom, 0px))`,
          borderTop: '1px solid var(--fc-line)',
        }}
      >
        <button onClick={onEdit} className="tabular text-body text-muted-foreground underline hover:text-foreground" style={{ ...plainBtn, textUnderlineOffset: 4, whiteSpace: 'nowrap' }}>
          의견 {opinionCount} · 레시피 수정
        </button>
        <span style={{ flex: 1 }} />
        <button onClick={onFinish} className="ta-btn-primary font-medium" style={{ height: 52, padding: '0 26px' }}>
          {practice ? '연습 끝 · 평가 남기기' : '추출 끝 · 평가 남기기'}
        </button>
      </footer>
    </div>
  );
}

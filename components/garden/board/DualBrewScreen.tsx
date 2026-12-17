'use client';

import type { BrewType, DripRecipe } from '@/lib/types';
import { honorific } from '@/lib/staff/names';
import { BREW_TINT, brewOnStyle } from '@/lib/garden/brew-colors';
import type { BrewView } from '@/lib/garden/brew-view';
import BrewRecipe from './BrewRecipe';
import { CloseButton } from '@/components/nav/CloseLink';

// 두 잔 함께 내리기 — 화면을 좌우 반으로 나눠 두 레시피를 나란히(2026-11-29 대표 결정 시안 A).
// 추출 화면(BrewScreen)의 [＋ 함께 내리기]로 들어온다. 왼쪽 드리퍼 = 왼쪽 레시피.
// 잔마다 [추출 끝 · 평가]가 따로 있고, 한 잔의 평가를 남기면 남은 한 잔이 평소 한 잔 화면으로 돌아간다.
// × 는 그 잔만 닫는다(평가 없이). HOT · ICE 는 잔마다 이름 옆에서 바꾼다(레시피가 한 타입뿐이면 글자 알약만).
// 두 잔이 같은 원두 · 같은 타입이어도 된다(같은 커피 두 잔) — 평가는 잔마다 따로 남는다.
// 휴대폰은 폭이 모자라 두 잔을 위아래로 쌓고 화면 전체를 스크롤한다.

export interface BrewCup {
  beanKey: string;
  bean: string;
  tasting: string;
  bt: BrewType;
  types: BrewType[]; // 이 원두에 레시피가 있는 타입 — 둘 다 있으면 HOT · ICE 전환이 보인다
  recipe: DripRecipe;
  meshText: string | null;
  fallback: boolean; // 판교 화면에서 양재천 레시피를 대신 보여주는 중
  practice: boolean; // 대기 중(판매 전) 원두 — 연습 추출
  opinionCount: number; // 이 레시피 버전에 쌓인 의견 수
}

const BREW_TYPES: BrewType[] = ['hot', 'ice'];
const plainBtn: React.CSSProperties = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' };

export default function DualBrewScreen({
  cups,
  staff,
  view,
  onView,
  onSetTimes,
  isMobile,
  onBack,
  onBtChange,
  onClose,
  onEdit,
  onFinish,
}: {
  cups: [BrewCup, BrewCup]; // 왼쪽 · 오른쪽
  staff: string;
  view: BrewView; // 푸어 시간축 보기 — 이 기기의 설정(두 잔 같이)
  onView: (v: BrewView) => void;
  onSetTimes: (i: 0 | 1) => void; // 그 잔의 푸어 시각 정하기 창 열기
  isMobile: boolean;
  onBack: () => void; // 두 잔 모두 닫고 라인업으로
  onBtChange: (i: 0 | 1, bt: BrewType) => void; // 그 잔의 HOT · ICE 전환
  onClose: (i: 0 | 1) => void; // 그 잔만 닫기
  onEdit: (i: 0 | 1) => void; // 그 잔의 의견 · 레시피 수정
  onFinish: (i: 0 | 1) => void; // 그 잔의 추출 끝 · 평가 남기기
}) {
  const pad = isMobile ? 16 : 28;
  return (
    <div className="bg-background text-foreground" style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column' }}>
      <header style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 16, padding: `14px ${pad}px` }}>
        <span className="text-body font-medium" style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          두 잔 함께 내리는 중
        </span>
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

      <div
        style={{
          flex: 1,
          minHeight: 0,
          // 휴대폰은 격자를 쓰지 않는다 — 높이가 정해진 격자에서 칸 높이가 줄어 두 잔이 겹쳤다(2026-11-29). 그냥 위아래로 흘려 스크롤
          display: isMobile ? 'block' : 'grid',
          gridTemplateColumns: isMobile ? undefined : 'minmax(0, 1fr) minmax(0, 1fr)',
          gridTemplateRows: isMobile ? undefined : 'minmax(0, 1fr)',
          overflowY: isMobile ? 'auto' : 'hidden',
        }}
      >
        {cups.map((c, idx) => {
          const i = idx as 0 | 1;
          const line = '1px solid var(--fc-line)';
          return (
            <section
              key={i}
              style={{
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                minHeight: isMobile ? undefined : 0,
                padding: `4px ${pad}px 0`,
                ...(i === 1 ? (isMobile ? { borderTop: line, marginTop: 12, paddingTop: 16 } : { borderLeft: line }) : {}),
              }}
            >
              <div style={{ flexShrink: 0, display: 'flex', alignItems: 'flex-start', gap: 12, paddingBottom: 14 }}>
                <h2 className="text-title font-medium" style={{ margin: 0, flex: 1, minWidth: 0, lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
                  {c.bean}
                </h2>
                {c.practice && (
                  <span className="fc-practice text-caption" title="대기 중(판매 전) 원두 — 레시피 세팅 · 연습 추출">
                    연습
                  </span>
                )}
                {c.types.length > 1 ? (
                  <div className="ta-seg" style={{ flexShrink: 0 }}>
                    {BREW_TYPES.map((t) => (
                      <button
                        key={t}
                        onClick={() => onBtChange(i, t)}
                        disabled={!c.types.includes(t)}
                        className={`ta-seg-item ${t === c.bt ? 'ta-seg-on' : ''} disabled:cursor-default disabled:opacity-30`}
                        style={{ minWidth: 56, ...(t === c.bt ? brewOnStyle(t) : {}) }}
                      >
                        {t.toUpperCase()}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span
                    className="rounded-full text-caption font-medium"
                    style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', height: 26, padding: '0 11px', background: BREW_TINT[c.bt].bg, color: BREW_TINT[c.bt].fg }}
                  >
                    {c.bt.toUpperCase()}
                  </span>
                )}
                <button
                  onClick={() => onClose(i)}
                  className="text-title text-muted-foreground hover:text-foreground"
                  style={{ ...plainBtn, flexShrink: 0, width: 28, height: 28, lineHeight: 1 }}
                  aria-label={`${c.bean} ${c.bt.toUpperCase()} 닫기`}
                  title="이 잔만 닫기"
                >
                  ×
                </button>
              </div>

              <div style={{ flex: isMobile ? 'none' : 1, minHeight: 0, overflowY: isMobile ? 'visible' : 'auto', display: 'flex', flexDirection: 'column', gap: 22, paddingBottom: 20 }}>
                <BrewRecipe r={c.recipe} tasting={c.tasting} meshText={c.meshText} fallback={c.fallback} narrow view={view} onView={onView} onSetTimes={() => onSetTimes(i)} />
              </div>

              <div
                style={{
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: isMobile ? '14px 0' : '14px 0 calc(14px + env(safe-area-inset-bottom, 0px))',
                  borderTop: line,
                }}
              >
                <button onClick={() => onEdit(i)} className="tabular text-body text-muted-foreground underline hover:text-foreground" style={{ ...plainBtn, textUnderlineOffset: 4, whiteSpace: 'nowrap' }}>
                  의견 {c.opinionCount} · 수정
                </button>
                <span style={{ flex: 1 }} />
                <button onClick={() => onFinish(i)} className="ta-btn-primary font-medium" style={{ height: 48, padding: '0 20px', whiteSpace: 'nowrap' }}>
                  {c.practice ? '연습 끝 · 평가' : '추출 끝 · 평가'}
                </button>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

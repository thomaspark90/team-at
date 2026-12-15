'use client';

import { Fragment, type ReactNode } from 'react';
import type { BrewType } from '@/lib/types';
import { flavorColors } from '@/lib/flavor-colors';
import { restStage, restTitle, type RoastInfo } from '@/lib/garden/roast';
import { restTextClass } from '../rest-class';

// 레시피 보드 첫 화면 — 원두 이름만 한 줄에 하나씩(2026-11-25 대표 결정 시안 B → 대기 중 시안 C).
// 판매 중이 위, 그 아래 「대기 중 N」 제목과 함께 대기 원두(판매 대기 + 레시피 없는 원두)를 투명도 50%로.
// 한 줄 = 노트 색 막대 · 원두명(아래에 영문명 작게) · 로스팅일 +NN · 레시피가 있는 타입(없으면 '레시피 없음') · ›
// 영문명은 발주 때 입력한 값 — 2026-12-02. 노트 글자는 여기선 빼고 색 막대로만(추출 화면에서 보인다)
// 레시피 숫자는 여기서 보이지 않는다. 줄을 누르면 그 줄 아래로 이름이 펼쳐지고(BrewerPicker — 2026-11-26 대표 결정, 창 대신 줄에서 펼치기),
// 이름을 누르면 추출 화면(BrewScreen). 한 번에 한 줄만 펼쳐진다 — 같은 줄을 다시 누르면 접힌다.
// 줄 모양은 globals.css 의 .fc-beanrow / .fc-beanrow-wait / .fc-beanrow-open / .fc-beanpanel.

export interface BoardBeanRow {
  beanKey: string;
  bean: string;
  beanEn: string; // 발주 때 입력한 영문명 — 없으면 빈 값
  memo?: string; // 라인업 코멘트(예: 선물) — 원두명과 로스팅일 사이에 보인다 (2026-12-10, lib/garden/gift.ts)
  tasting: string;
  types: BrewType[]; // 이 지점에서 볼 수 있는 레시피 타입 — HOT 먼저. 비어 있으면 '레시피 없음'
  roast: RoastInfo | null; // 최근 발주의 로스팅일(안 적었으면 발주일+1 추정). 발주 기록이 없으면 null
}

// 줄 앞 세로 막대 — 노트 대표색 위에서 아래로. 노트가 없으면 회색
const barStyle = (tasting: string): React.CSSProperties => {
  const cs = flavorColors(tasting);
  if (cs.length === 0) return {};
  return { backgroundImage: `linear-gradient(180deg, ${cs[0]}, ${cs[cs.length - 1]})` };
};

// 'YYYY-MM-DD' → 'MM.DD'
const md = (ymd: string) => `${ymd.slice(5, 7)}.${ymd.slice(8, 10)}`;

function Row({ r, waiting, open, isMobile, onPick }: { r: BoardBeanRow; waiting: boolean; open: boolean; isMobile: boolean; onPick: (beanKey: string) => void }) {
  return (
    <button
      type="button"
      className={`fc-beanrow${waiting ? ' fc-beanrow-wait' : ''}${open ? ' fc-beanrow-open' : ''}`}
      aria-expanded={open}
      onClick={() => onPick(r.beanKey)}
    >
      <span className="bg-muted" style={{ width: 8, minHeight: 44, alignSelf: 'stretch', borderRadius: 999, flexShrink: 0, ...barStyle(r.tasting) }} />
      {/* 원두명 + 로스팅일 — 넓은 화면은 한 줄, 휴대폰은 로스팅일을 이름 아래 줄로 */}
      <span
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'flex-start' : 'baseline',
          gap: isMobile ? 3 : 18,
        }}
      >
        {/* 원두명은 자르지 않고 줄바꿈 — 한글은 어절 단위. 아래에 영문명(작게) */}
        <span style={{ flex: isMobile ? 'none' : 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="text-title font-medium" style={{ lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
            {r.bean}
          </span>
          {/* 영문명 — 작게(2026-12-02 대표 지시). 2026-12-12 디자인 시스템 v2: 램프 예외 폐지 → 캡션 12 */}
          {r.beanEn && (
            <span className="text-caption text-muted-foreground" style={{ lineHeight: 1.35, letterSpacing: '0.01em', overflowWrap: 'anywhere' }}>
              {r.beanEn}
            </span>
          )}
        </span>
        {/* 라인업 코멘트 — 대표가 발주·수령 때 적은 한마디(예: 선물). 원두명과 로스팅일 사이 */}
        {r.memo && (
          <span className="text-caption font-medium text-foreground" style={{ flexShrink: 1, minWidth: 0, maxWidth: isMobile ? '100%' : 220, overflowWrap: 'anywhere' }}>
            {r.memo}
          </span>
        )}
        {r.roast && (
          <span className="tabular text-caption text-muted-foreground" style={{ whiteSpace: 'nowrap' }} title={restTitle(r.roast)}>
            로스팅 {md(r.roast.date)}
            {r.roast.estimated && ' 추정'}
            {/* 로스팅 후 지난 날수 — 표기(D+N)와 색 모두 필터커피 화면의 D+ 와 같다(2026-11-26 대표 지시: +N → D+N) */}
            {/* 2026-12-12 v2: 색은 글자가 아닌 파스텔 칸(tone span) — 칸이 글자 폭만 덮게 자리 폭은 바깥 span 이 잡는다 */}
            <span style={{ display: 'inline-block', minWidth: isMobile ? 0 : 50, marginLeft: isMobile ? 6 : 8, textAlign: 'right' }}>
              <span className={`${isMobile ? 'text-caption' : 'text-body'} font-medium ${restTextClass[restStage(r.roast.days)]}`}>D+{r.roast.days}</span>
            </span>
          </span>
        )}
      </span>
      <span className="text-caption text-muted-foreground" style={{ whiteSpace: 'nowrap', minWidth: isMobile ? 0 : 62, textAlign: 'right' }}>
        {r.types.length > 0 ? r.types.map((t) => t.toUpperCase()).join(' · ') : '레시피 없음'}
      </span>
      {/* 펼치면 아래를 향한다 */}
      <span className="fc-beanrow-chev text-title text-muted-foreground" aria-hidden="true" style={{ lineHeight: 1 }}>
        ›
      </span>
    </button>
  );
}

export default function BoardBeanList({
  selling,
  waiting,
  isMobile,
  openKey,
  renderPanel,
  onPick,
}: {
  openKey: string | null; // 펼쳐진 원두(이름 고르는 중)
  renderPanel: (beanKey: string) => ReactNode; // 펼친 줄 아래에 들어갈 것 — 이름 버튼 · 대기 · 품절 · 판매 시작
  selling: BoardBeanRow[]; // 판매 중
  waiting: BoardBeanRow[]; // 대기 중 — 판매 대기(레시피 있음) 먼저, 레시피 없는 원두가 뒤
  isMobile: boolean;
  onPick: (beanKey: string) => void;
}) {
  return (
    // 아래 여백 — 오른쪽 아래 「아카이브」 고정 버튼이 마지막 줄을 가리지 않게
    <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: isMobile ? '4px 16px 96px' : '4px 20px 96px' }}>
      {selling.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {selling.map((r) => (
            <Fragment key={r.beanKey}>
              <Row r={r} waiting={false} open={openKey === r.beanKey} isMobile={isMobile} onPick={onPick} />
              {openKey === r.beanKey && renderPanel(r.beanKey)}
            </Fragment>
          ))}
        </div>
      )}
      {waiting.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: selling.length > 0 ? '28px 6px 10px' : '8px 6px 10px' }}>
            <span className="text-body font-medium">대기 중</span>
            <span className="tabular text-caption text-muted-foreground">{waiting.length} · 아직 판매 전</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {waiting.map((r) => (
              <Fragment key={r.beanKey}>
                <Row r={r} waiting open={openKey === r.beanKey} isMobile={isMobile} onPick={onPick} />
                {openKey === r.beanKey && renderPanel(r.beanKey)}
              </Fragment>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

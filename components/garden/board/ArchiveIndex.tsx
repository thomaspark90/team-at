'use client';

import type { ReactNode } from 'react';
import type { BrewType, DripRecipe } from '@/lib/types';
import { bypassOf } from '@/lib/garden/bypass';

// 필터 커피 아카이브 — 책 뒤 「인덱스」 쪽처럼(2026-11-29 대표 지시, 레퍼런스: NASA 그래픽 표준 매뉴얼 목차).
// 왼쪽 단 = 번호 + 국가(굵게), 오른쪽 단 = 원두명 ····· HOT·ICE + 레시피 값. 묶음마다 위에 가는 괘선 하나.
// 레시피 값은 표처럼 세로 칸으로 선다 — 칸 이름(도징량 · 총 추출량 · 온도 · Mesh · 시간 · 기타)은 맨 위에 한 번만 적고, 줄에는 숫자만.
// 카드·그림자·색 막대 없이 글자와 선만 — 원두 이름과 레시피 숫자를 훑어 찾는 화면이다.
// 품절한 원두만이 아니라 판매 중 · 대기 중 원두도 모두 싣는다(같은 날 대표 지시) — 이름 옆에 상태 글자, 레시피가 없는 원두는 값 칸을 비운다.
// 줄을 누르면 레시피 카드 크게 보기(되돌리기 · 기록 삭제는 품절 원두의 카드 안에 있다). 레시피가 없는 줄은 눌리지 않는다.
// 모양은 globals.css 의 .fc-index-* — 한 장 전체가 격자 하나라 HOT·ICE 와 값 칸이 묶음이 달라도 세로로 한 줄에 선다.
// 휴대폰 폭(700px 이하)에서는 한 단으로 접히고 점선·칸 이름이 빠진다(Mesh 만 값 앞에 글자로 붙는다).

export interface ArchiveIndexBean {
  beanKey: string;
  bean: string;
  ice: DripRecipe | null;
  hot: DripRecipe | null;
  tag?: string; // 이름 옆 상태 글자 — '판매 중' · '대기 중'. 품절은 비운다
  memo?: string; // 라인업 코멘트(예: 선물) — 이름 옆에 같이 (2026-12-10, lib/garden/gift.ts)
}

// 보드와 같이 HOT 먼저
const TYPES: BrewType[] = ['hot', 'ice'];

// 값 칸 — 순서가 곧 세로 칸 순서. 맨 위 칸 이름과 줄의 값이 같은 자리에 선다
const COLS = [
  { key: 'dose', label: '도징량' },
  { key: 'water', label: '총 추출량' }, // waterG — 푸어링 합(가수 제외)
  { key: 'temp', label: '온도' },
  { key: 'mesh', label: 'Mesh' },
  { key: 'time', label: '시간' },
  { key: 'etc', label: '기타' },
] as const;
type ColKey = (typeof COLS)[number]['key'];

// 레시피 값 — 비어 있는 값은 빈 칸. 기타 = 가수(추출 뒤 더하는 물)
const recipeCells = (r: DripRecipe, meshText: string | null): Record<ColKey, string> => ({
  dose: r.doseG != null ? `${r.doseG}g` : '',
  water: r.waterG != null ? `${r.waterG}g` : '',
  temp: r.tempC != null ? `${r.tempC}°` : '',
  mesh: meshText ?? '',
  time: r.totalTime || '',
  etc: bypassOf(r) > 0 ? `가수 +${bypassOf(r)}g` : '',
});

export default function ArchiveIndex({
  sections,
  total,
  storeLabel,
  meshText,
  filter,
  onOpen,
}: {
  sections: { country: string; groups: ArchiveIndexBean[] }[]; // 국가순 · 국가 안에서는 최근 수정순
  total: number; // 실린 원두 전체 수(탭으로 거르기 전)
  storeLabel: string; // 레시피 기준 지점
  meshText: (r: DripRecipe) => string | null; // 이 지점 분쇄도 표기
  filter?: ReactNode; // 국가 탭
  onOpen: (beanKey: string) => void;
}) {
  return (
    <div className="fc-index">
      <div className="fc-index-sec fc-index-head">
        <div className="text-body font-semibold">Index</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <p className="text-body" style={{ margin: 0, maxWidth: 420, lineHeight: 1.45, wordBreak: 'keep-all' }}>
            원두 <span className="tabular">{total}</span>종의 레시피 — 판매 중 · 대기 중 · 품절 모두. 국가 가나다순, 국가 안에서는 최근 수정순, {storeLabel} 기준.
            줄을 누르면 레시피 카드가 열립니다.
          </p>
          {filter}
        </div>
      </div>

      {/* 값 칸 이름 — 맨 위에 한 번만 */}
      {sections.length > 0 && (
        <div className="fc-index-cols text-caption text-muted-foreground" aria-hidden="true">
          {COLS.map((c) => (
            <span key={c.key} className={`fc-index-c fc-index-c-${c.key}`}>
              {c.label}
            </span>
          ))}
        </div>
      )}

      {sections.map(({ country, groups }, i) => (
        <section key={country} className="fc-index-sec">
          <h2 className="text-body font-semibold" style={{ margin: 0, display: 'flex', gap: 10, alignItems: 'baseline' }}>
            <span className="tabular">{i + 1}</span>
            <span style={{ wordBreak: 'keep-all' }}>{country}</span>
          </h2>
          <div className="fc-index-rows">
            {groups.map((g, j) => {
              const types = TYPES.filter((t) => g[t]);
              // 레시피가 없는 원두 — 이름만 한 줄, 값 칸은 비운다. 열어 볼 카드가 없어 눌리지 않는다
              const lines: (BrewType | null)[] = types.length > 0 ? types : [null];
              return (
                <button
                  key={g.beanKey}
                  type="button"
                  className="fc-index-row"
                  disabled={types.length === 0}
                  onClick={() => onOpen(g.beanKey)}
                  title={types.length > 0 ? '레시피 카드 열기' : '레시피 없음'}
                >
                  {lines.map((t, k) => {
                    const r = t ? g[t] : null;
                    const cells = r ? recipeCells(r, meshText(r)) : null;
                    return (
                      <span key={t ?? 'none'} className="fc-index-line">
                        <span className="fc-index-num tabular text-caption text-muted-foreground">{k === 0 ? `${i + 1}.${j + 1}` : ''}</span>
                        <span className="fc-index-lead">
                          {k === 0 && <span className="fc-index-name text-body">{g.bean}</span>}
                          {k === 0 && g.tag && <span className="fc-index-tag text-caption text-muted-foreground">{g.tag}</span>}
                          {k === 0 && g.memo && <span className="fc-index-tag text-caption font-medium text-foreground">{g.memo}</span>}
                          <span className="fc-index-dots" aria-hidden="true" />
                        </span>
                        <span className="fc-index-type text-caption text-muted-foreground">{t ? t.toUpperCase() : ''}</span>
                        {COLS.map((c) => (
                          <span key={c.key} className={`fc-index-c fc-index-c-${c.key} fc-index-val tabular text-body`}>
                            {cells ? cells[c.key] : ''}
                          </span>
                        ))}
                      </span>
                    );
                  })}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

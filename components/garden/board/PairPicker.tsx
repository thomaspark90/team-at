'use client';

import { useState } from 'react';
import type { BrewType } from '@/lib/types';
import { flavorColors } from '@/lib/flavor-colors';
import { BREW_TINT } from '@/lib/garden/brew-colors';

// 「＋ 함께 내리기」 — 추출 화면 윗줄의 버튼(2026-11-29 대표 결정 시안 A).
// 누르면 같이 내릴 원두 목록이 버튼 아래로 뜬다. 줄마다 HOT · ICE 버튼 — 한 번 눌러 원두와 타입을 같이 고른다.
// 고르면 화면이 두 잔 나란히(DualBrewScreen)로 바뀐다. 지금 내리는 원두 · 타입도 그대로 나온다 — 같은 커피 두 잔도 고를 수 있다(2026-11-29).
// (처음엔 지금 내리는 잔을 목록에서 뺐더니, 그 원두만 HOT 버튼이 없는 것처럼 보였다.)

export interface PairOption {
  beanKey: string;
  bean: string;
  tasting: string;
  types: BrewType[]; // 고를 수 있는 타입 — HOT 먼저
  practice: boolean; // 대기 중(판매 전) 원두
}

const barStyle = (tasting: string): React.CSSProperties => {
  const cs = flavorColors(tasting);
  if (cs.length === 0) return {};
  return { backgroundImage: `linear-gradient(180deg, ${cs[0]}, ${cs[cs.length - 1]})` };
};

export default function PairPicker({ options, isMobile, onPick }: { options: PairOption[]; isMobile: boolean; onPick: (beanKey: string, bt: BrewType) => void }) {
  const [open, setOpen] = useState(false);
  if (options.length === 0) return null;
  return (
    <div style={{ position: isMobile ? 'static' : 'relative', flexShrink: 0 }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="bg-background text-body"
        style={{ height: 36, padding: '0 14px', border: 0, borderRadius: 999, boxShadow: 'var(--fc-lift)', color: 'inherit', fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap' }}
      >
        ＋ 함께 내리기
      </button>
      {open && (
        <>
          {/* 바깥을 누르면 닫힌다 */}
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 60 }} />
          <div
            className="bg-background"
            style={{
              position: 'absolute',
              zIndex: 61,
              top: isMobile ? 112 : 'calc(100% + 10px)',
              ...(isMobile ? { left: 16, right: 16 } : { right: 0, width: 440 }),
              maxHeight: '70dvh',
              overflowY: 'auto',
              padding: 8,
              borderRadius: 12,
              boxShadow: 'var(--fc-lift-strong), 0 0 0 1px var(--fc-line)',
            }}
          >
            <div className="text-caption text-muted-foreground" style={{ padding: '8px 10px 6px' }}>
              같이 내릴 원두 · HOT / ICE 를 눌러 고르기
            </div>
            {options.map((o) => (
              <div key={o.beanKey} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 10px' }}>
                <span className="bg-muted" style={{ width: 8, alignSelf: 'stretch', minHeight: 40, borderRadius: 999, flexShrink: 0, ...barStyle(o.tasting) }} />
                <span className="text-body font-medium" style={{ flex: 1, minWidth: 0, lineHeight: 1.3, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
                  {o.bean}
                  {o.practice && (
                    <span className="text-caption text-muted-foreground" style={{ marginLeft: 8, fontWeight: 400 }}>
                      연습
                    </span>
                  )}
                </span>
                {o.types.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onPick(o.beanKey, t);
                    }}
                    className="text-body font-medium"
                    style={{ flexShrink: 0, width: 64, height: 44, border: 0, borderRadius: 10, background: BREW_TINT[t].bg, color: BREW_TINT[t].fg, fontFamily: 'inherit', cursor: 'pointer' }}
                  >
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

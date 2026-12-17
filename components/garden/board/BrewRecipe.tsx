'use client';

import type { DripRecipe } from '@/lib/types';
import { flavorGradient } from '@/lib/flavor-colors';
import { bypassOf, drinkG } from '@/lib/garden/bypass';
import { pourName } from '@/lib/garden/pour-name';
import { timelineOf } from '@/lib/garden/pour-time';
import type { BrewView } from '@/lib/garden/brew-view';
import PourTimeline from './PourTimeline';

// 추출 화면의 레시피 본문 — 노트 색 띠 · 큰 숫자 4개 · 붓기 표 · 메모 · 추출비/추출 시간 · 노트(남은 공간 정중앙).
// 한 잔 화면(BrewScreen)과 두 잔 나란히 화면(DualBrewScreen)이 같이 쓴다. 세로 간격은 부모(flex column gap)가 정한다.
// 푸어 시작 시각을 정해 둔 레시피는 붓기 표 대신 시간축(PourTimeline) — 막대 · 밑줄은 기기마다 고른다(2026-12-17).
// narrow — 폭이 좁은 자리(휴대폰 · 두 잔 나란히의 한 칸): 큰 숫자를 2 × 2로.

const rowGrid: React.CSSProperties = { display: 'grid', gridTemplateColumns: '1fr auto 88px', gap: 16, alignItems: 'baseline', padding: '13px 0' };

export default function BrewRecipe({
  r,
  tasting,
  meshText,
  fallback = false,
  narrow,
  view,
  onView,
  onSetTimes,
}: {
  r: DripRecipe;
  tasting: string;
  meshText: string | null; // 이 지점 분쇄도 표기
  fallback?: boolean; // 판교 화면에서 양재천 레시피를 대신 보여주는 중
  narrow: boolean;
  view: BrewView; // 시간축 보기 — 이 기기의 설정
  onView: (v: BrewView) => void;
  onSetTimes: () => void; // 푸어 시각 정하기 — 시각이 아직 없는 레시피에서만 보인다
}) {
  const timeline = timelineOf(r.pours, r.totalTime);
  const other: BrewView = view === 'bar' ? 'line' : 'bar';
  const ratio = r.doseG && r.waterG ? `1:${(r.waterG / r.doseG).toFixed(1)}` : null;
  return (
    <>
      {/* 노트 색 — 보드 카드와 같은 얇은 띠 */}
      <div className="bg-muted" style={{ height: 6, borderRadius: 999, flexShrink: 0, backgroundImage: flavorGradient(tasting) ?? undefined }} />

      {fallback && (
        <p className="text-caption text-muted-foreground" style={{ margin: '-8px 0 0' }}>
          판교 레시피 없음 · 양재천 레시피 기준(분쇄도는 판교 환산)
        </p>
      )}

      {/* 큰 숫자 한 줄(좁으면 2 × 2) — 숫자 위, 라벨은 아래 옅게 */}
      <div className="tabular" style={{ display: 'grid', gridTemplateColumns: `repeat(${narrow ? 2 : 4}, minmax(0, 1fr))`, columnGap: 16, rowGap: 24 }}>
        <Stat label="도징량" value={r.doseG != null ? `${r.doseG}g` : null} />
        <Stat label="추출량" value={r.waterG != null ? `${r.waterG}g` : null} />
        <Stat label="온도" value={r.tempC != null ? `${r.tempC}°` : null} />
        <Stat label="분쇄도 EK43" value={meshText} warn={meshText === '재측정 필요'} />
      </div>

      {timeline && <PourTimeline pours={r.pours!} starts={timeline.starts} total={timeline.total} tasting={tasting} view={view} />}

      {r.pours && r.pours.length > 0 && (!timeline || bypassOf(r) > 0) && (
        <div className="tabular text-title" style={{ display: 'flex', flexDirection: 'column', borderBottom: '1px solid var(--fc-line)' }}>
          {!timeline && r.pours.map((s, i) => {
            const cum = r.pours!.slice(0, i + 1).reduce((a, x) => a + x.water, 0);
            return (
              <div key={i} style={{ ...rowGrid, borderTop: '1px solid var(--fc-line)' }}>
                <span className="text-muted-foreground">
                  {s.at ? `${s.at} ` : ''}
                  {pourName(s.label, i)}
                </span>
                <span>{s.water}g</span>
                <span className="text-muted-foreground" style={{ textAlign: 'right' }}>
                  {cum}g
                </span>
              </div>
            );
          })}
          {/* 가수 — 추출이 끝난 뒤 서버에 더하는 물. 오른쪽은 음료량(추출량 + 가수) */}
          {bypassOf(r) > 0 && (
            <div style={{ ...rowGrid, borderTop: '1px solid var(--fc-line)' }}>
              <span className="text-muted-foreground">가수 (추출 후)</span>
              <span>+{bypassOf(r)}g</span>
              <span className="text-muted-foreground" style={{ textAlign: 'right' }}>
                {drinkG(r) != null ? `${drinkG(r)}g` : ''}
              </span>
            </div>
          )}
        </div>
      )}

      {r.notes && (
        <p className="text-body text-muted-foreground" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
          {r.notes}
        </p>
      )}

      {/* 추출비 · 추출 시간 */}
      <div
        className="tabular text-body"
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 20, rowGap: 6 }}
      >
        <span style={{ whiteSpace: 'nowrap' }}>{ratio && `추출비: ${ratio}`}</span>
        {(timeline || !!r.pours?.length) && (
          <button
            type="button"
            onClick={() => (timeline ? onView(other) : onSetTimes())}
            className="text-body text-muted-foreground underline hover:text-foreground"
            style={{ background: 'none', border: 'none', padding: '10px 4px', margin: '-10px 0', cursor: 'pointer', fontFamily: 'inherit', textUnderlineOffset: 4, whiteSpace: 'nowrap' }}
            title={timeline ? '고른 보기는 이 기기에 저장돼요' : undefined}
          >
            {!timeline ? '푸어 시각 정하기' : other === 'bar' ? '막대로 보기' : '밑줄로 보기'}
          </button>
        )}
        <span style={{ whiteSpace: 'nowrap' }}>{r.totalTime && `추출 시간: ${r.totalTime}`}</span>
      </div>

      {/* 노트 — 아래 남은 빈 공간의 정중앙(가로·세로). 화면 높이가 바뀌어도 자동으로 가운데 (2026-12-02 대표 지시) */}
      {tasting && (
        <div style={{ flex: '1 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 0' }}>
          <span className="text-body text-muted-foreground" style={{ textAlign: 'center', wordBreak: 'keep-all' }}>
            {tasting}
          </span>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, warn = false }: { label: string; value: string | null; warn?: boolean }) {
  return (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div
        className={warn ? 'text-body ta-tone-warn ' : 'text-display'}
        style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.15 }}
      >
        {value ?? '—'}
      </div>
      <div className="text-caption text-muted-foreground" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {label}
      </div>
    </div>
  );
}

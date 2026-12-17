'use client';

import { useState } from 'react';
import StepField from '@/components/garden/StepField';
import { POUR_TIME_STEP as STEP, defaultStarts, evenStarts, fmtTime, isEven, spread } from '@/lib/garden/pour-time';

// 푸어 시작 시각 설정(2026-12-17) — 태블릿 '레시피 조절'과 필터커피 설정 창이 같이 쓴다. 뜸은 늘 0:00 이라 1차부터 정한다.
// 기본은 「1차 시작 + 푸어 간격」 두 줄, 차수마다 다르면 [차수마다 다르게]로 한 줄씩. 5초 단위, 추출 시간을 넘지 않는다.

const linkCls = 'text-body text-muted-foreground underline hover:text-foreground';
const linkStyle: React.CSSProperties = { background: 'none', border: 'none', padding: '10px 0', cursor: 'pointer', fontFamily: 'inherit', textUnderlineOffset: 4, whiteSpace: 'nowrap' };

export default function PourTimeEditor({
  starts,
  count,
  total,
  onChange,
}: {
  starts: number[] | null; // 1차부터의 시작 시각(초), null = 아직 정하지 않음
  count: number; // 푸어링 횟수(뜸 제외)
  total: number | null; // 추출 시간(초)
  onChange: (starts: number[] | null) => void;
}) {
  const [open, setOpen] = useState(false); // 같은 간격이어도 차수마다 보기
  const limit = total ?? Infinity; // 마지막 푸어는 이 시각 전에 시작
  const each = !!starts && count > 1 && (open || !isEven(starts));

  if (!starts) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span className="text-body">푸어 시작 시각</span>
        <button type="button" className={linkCls} style={linkStyle} disabled={total == null} onClick={() => onChange(defaultStarts(count, total))}>
          {total == null ? '추출 시간을 먼저 정해 주세요' : '정하기'}
        </button>
      </div>
    );
  }

  const first = starts[0];
  const gap = count > 1 ? starts[1] - first : 0;
  const last = starts[starts.length - 1];
  const toEven = () => {
    setOpen(false);
    // 1차 시각과 첫 간격으로 고르게 — 추출 시간을 넘으면 간격을 줄인다
    onChange(spread(first, gap, count, total));
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <span className="text-caption text-muted-foreground">푸어 시작 시각</span>
        <span style={{ display: 'flex', gap: 16 }}>
          {count > 1 && (
            <button type="button" className={linkCls} style={linkStyle} onClick={() => (each ? toEven() : setOpen(true))}>
              {each ? '같은 간격으로' : '차수마다 다르게'}
            </button>
          )}
          <button type="button" className={linkCls} style={linkStyle} onClick={() => { setOpen(false); onChange(null); }}>
            지우기
          </button>
        </span>
      </div>
      {each ? (
        starts.map((s, i) => (
          <StepField
            key={i}
            label={`${i + 1}차 시작`}
            text={fmtTime(s)}
            minusOff={s - STEP <= (starts[i - 1] ?? 0)}
            plusOff={s + STEP >= (starts[i + 1] ?? limit)}
            onStep={(dir) => onChange(starts.map((x, j) => (j === i ? x + dir * STEP : x)))}
          />
        ))
      ) : (
        <>
          <StepField
            label="1차 시작"
            text={fmtTime(first)}
            minusOff={first <= STEP}
            plusOff={last + STEP >= limit}
            onStep={(dir) => onChange(evenStarts(first + dir * STEP, gap, count))}
          />
          {count > 1 && (
            <StepField
              label="푸어 간격"
              text={`${gap}초`}
              minusOff={gap <= STEP}
              plusOff={last + STEP * (count - 1) >= limit}
              onStep={(dir) => onChange(evenStarts(first, gap + dir * STEP, count))}
            />
          )}
        </>
      )}
    </div>
  );
}

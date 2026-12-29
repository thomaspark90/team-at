import { Stepper } from '@/components/garden/StepField';
import { POUR_TIME_STEP as STEP, fmtTime, shiftStarts } from '@/lib/garden/pour-time';

// 푸어링 한 줄에 이름 · 붓는 양 · 누적 · 시작 시각을 모은 목록(2026-12-17 대표 결정) — PourSection 이 쓴다.
// onWater 가 있으면 붓는 양을 눌러 고른다. 시각을 아직 안 정했으면 양만 보인다. 앞 차수를 옮기면 뒤 차수도 같은 만큼 따라간다(shiftStarts).
const WATER_OPTS = Array.from({ length: 17 }, (_, i) => 20 + i * 5); // 차수당 20~100g (5g)
// 범위 밖의 구 기록 값은 그 값도 선택지에 넣는다
const waterOpts = (cur: number) => (WATER_OPTS.includes(cur) ? WATER_OPTS : [...WATER_OPTS, cur].sort((a, b) => a - b));

export default function PourRows({
  waters,
  names,
  starts,
  total,
  onChange,
  onWater,
}: {
  waters: number[]; // 뜸부터의 붓는 양(g)
  names?: string[]; // 단계 이름 — 없으면 뜸 · 1차 · 2차
  starts: number[] | null; // 1차부터의 시작 시각(초)
  total: number | null; // 추출 시간(초)
  onChange: (starts: number[]) => void;
  onWater?: (i: number, water: number) => void;
}) {
  return (
    <div>
      {waters.map((w, i) => (
        <div key={i} className="tabular text-body" style={{ display: 'flex', alignItems: 'center', minHeight: 48 }}>
          {/* 폭 360px 휴대폰에서도 + 버튼이 넘치지 않게 이름 칸만 줄인다 */}
          <span style={{ minWidth: 'clamp(30px, calc(100vw - 330px), 44px)', flexShrink: 0, whiteSpace: 'nowrap', paddingRight: names ? 4 : 0 }}>{names?.[i] ?? (i ? `${i}차` : '뜸')}</span>
          <span className="text-muted-foreground" style={{ width: 50, flexShrink: 0 }}>
            {onWater ? (
              <select
                aria-label={`${names?.[i] ?? (i ? `${i}차` : '뜸')} 붓는 양`}
                value={w}
                onChange={(e) => onWater(i, Number(e.target.value))}
                className="text-body hover:text-foreground"
                style={{ width: 46, height: 40, padding: 0, border: 'none', background: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none', textDecoration: 'underline', textDecorationThickness: 1, textUnderlineOffset: 5 }}
              >
                {waterOpts(w).map((n) => (
                  <option key={n} value={n}>
                    +{n}g
                  </option>
                ))}
              </select>
            ) : (
              `+${w}g`
            )}
          </span>
          <span style={{ flex: 1 }}>{waters.slice(0, i + 1).reduce((a, x) => a + x, 0)}g</span>
          {/* 뜸은 늘 0:00 — 스테퍼의 숫자 칸(폭 68, 오른쪽 버튼 40 + 간격 8)과 세로로 맞춘다 */}
          {starts && i === 0 && (
            <span className="text-muted-foreground" style={{ width: 68, marginRight: 48, textAlign: 'center' }}>
              0:00
            </span>
          )}
          {starts && i > 0 && (
            <Stepper
              label={`${i}차 시작`}
              text={fmtTime(starts[i - 1])}
              minusOff={!shiftStarts(starts, i - 1, -STEP, total)}
              plusOff={!shiftStarts(starts, i - 1, STEP, total)}
              onStep={(dir) => onChange(shiftStarts(starts, i - 1, dir * STEP, total) ?? starts)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

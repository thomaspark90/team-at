import type { PourStep } from '@/lib/types';
import type { BrewView } from '@/lib/garden/brew-view';
import { fmtTime } from '@/lib/garden/pour-time';
import { flavorColors } from '@/lib/flavor-colors';

// 푸어 시간축(2026-12-17 대표 결정, 피그마 시안 5-1 · 5-2) — 위에 차수 이름과 점 찍힌 시간선, 아래에 차수마다 한 줄씩 계단으로.
// 한 줄 = 시작 시각 · 붓는 양 · 저울 목표(누적). 줄의 왼쪽 끝이 그 푸어의 시작, 길이가 다음 푸어까지의 시간.
// view 는 기기마다 고른다: bar = 옅은 막대, line = 밑줄. 색은 첫 테이스팅 노트 색(원두마다 다르다).

const ROW_MIN = 176; // 한 줄에 세 값이 들어가는 최소 폭(px)
const AXIS_Y = 40;

const nameOf = (p: PourStep, i: number) => p.label ?? (i === 0 ? '뜸' : `${i}차`); // 뜸 초는 시간축에 이미 보인다

export default function PourTimeline({ pours, starts, total, tasting, view }: { pours: PourStep[]; starts: number[]; total: number; tasting: string; view: BrewView }) {
  const n = pours.length;
  const last = starts[n - 1];
  const color = flavorColors(tasting)[0] ?? '#8a8a8a';
  const bar = view === 'bar';
  // 시각 → 왼쪽 위치. 폭이 좁으면(휴대폰 · 두 잔) 마지막 줄이 들어갈 만큼 시간축 전체를 같은 비율로 줄인다
  const x = (i: number) => (i >= n ? '100%' : i === 0 ? '0px' : `min(${(starts[i] / total) * 100}%, calc((100% - ${ROW_MIN}px) * ${starts[i] / last}))`);
  const seg = (i: number) => `calc(${x(i + 1)} - ${x(i)})`;
  const cum = pours.map((_, i) => pours.slice(0, i + 1).reduce((a, p) => a + p.water, 0));

  return (
    <div className="tabular" role="list" aria-label="푸어 시작 시각">
      <div aria-hidden style={{ position: 'relative', height: AXIS_Y + 4, marginBottom: bar ? 20 : 12 }}>
        <div className={bar ? undefined : 'bg-line'} style={{ position: 'absolute', left: 0, right: 0, top: AXIS_Y, height: 1, background: bar ? color : undefined }} />
        {pours.map((p, i) => (
          <span key={i} className="text-body text-muted-foreground" style={{ position: 'absolute', top: 0, left: x(i), width: seg(i), textAlign: 'center', whiteSpace: 'nowrap' }}>
            {nameOf(p, i)}
          </span>
        ))}
        {Array.from({ length: n + 1 }, (_, i) => (
          <span
            key={i}
            style={{ position: 'absolute', top: AXIS_Y - 2.5, left: x(i), width: 6, height: 6, borderRadius: 999, background: color, transform: i === 0 ? undefined : i === n ? 'translateX(-100%)' : 'translateX(-50%)' }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: bar ? 8 : 4 }}>
        {pours.map((p, i) => (
          <div
            key={i}
            role="listitem"
            aria-label={`${nameOf(p, i)} ${fmtTime(starts[i])} 시작, ${p.water}g 부어 ${cum[i]}g까지`}
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              height: bar ? 44 : 46,
              marginLeft: x(i),
              width: `max(${ROW_MIN}px, ${seg(i)})`,
              whiteSpace: 'nowrap',
              ...(bar
                ? { padding: '0 14px 0 12px', borderRadius: '0 8px 8px 0', background: `linear-gradient(90deg, ${color}00, ${color}2B)` }
                : { padding: `0 ${i < n - 1 ? 8 : 0}px 2px 0` }),
            }}
          >
            <span className="text-title">{fmtTime(starts[i])}</span>
            <span className="text-body text-muted-foreground">+{p.water}g</span>
            <span className="text-title font-medium">{cum[i]}g</span>
            {!bar && <span aria-hidden style={{ position: 'absolute', left: 0, right: i < n - 1 ? 8 : 0, bottom: 0, height: 2, background: `linear-gradient(90deg, ${color}00, ${color})` }} />}
          </div>
        ))}
      </div>
    </div>
  );
}

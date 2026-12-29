import { defaultStarts } from '@/lib/garden/pour-time';
import PourCountField from '@/components/garden/PourCountField';
import PourRows from '@/components/garden/PourRows';

// 「푸어링」 묶음 — 제목 · 시각 정하기/지우기 · 횟수 · 차수별 줄(2026-12-17 대표 결정). RecipeQuickEdit 과 RecipeForm 이 같이 쓴다.
export default function PourSection({
  count,
  waters,
  names,
  starts,
  total,
  onCount,
  onStarts,
  onWater,
}: {
  count: number | null; // 뜸 제외 횟수. 뜸으로 시작하지 않는 구 기록은 null — 횟수를 고르면 뜸부터 다시 나뉜다
  waters: number[];
  names?: string[]; // 구 기록의 단계 이름 — 없으면 뜸 · 1차 · 2차
  starts: number[] | null;
  total: number | null;
  onCount: (n: number) => void;
  onStarts: (starts: number[] | null) => void;
  onWater?: (i: number, water: number) => void; // 있으면 차수별 물량을 직접 고를 수 있다
}) {
  return (
    <section className="ta-panel" style={{ flexShrink: 0, paddingTop: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40 }}>
        <h3 className="text-body font-medium" style={{ margin: 0 }}>
          푸어링
        </h3>
        {!!count && (
          <button
            type="button"
            disabled={!starts && total == null}
            onClick={() => onStarts(starts ? null : defaultStarts(count, total))}
            className={starts ? 'text-caption text-muted-foreground hover:text-foreground' : 'text-body text-muted-foreground underline hover:text-foreground'}
            style={{ background: 'none', border: 'none', height: 40, padding: 0, cursor: 'pointer', fontFamily: 'inherit', textUnderlineOffset: 4 }}
          >
            {starts ? '시각 지우기' : total == null ? '추출 시간을 먼저 정해 주세요' : '푸어 시각 정하기'}
          </button>
        )}
      </div>
      <PourCountField bare value={count} onPick={onCount} />
      <div style={{ marginTop: 4 }}>
        <PourRows waters={waters} names={names} starts={starts} total={total} onChange={onStarts} onWater={onWater} />
      </div>
      {starts && starts.length > 1 && (
        <p className="text-caption text-muted-foreground" style={{ margin: '8px 0 0' }}>
          앞 차수를 옮기면 뒤 차수도 같은 만큼 따라 옮겨져요
        </p>
      )}
    </section>
  );
}

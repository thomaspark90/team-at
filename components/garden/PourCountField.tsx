import { POUR_COUNT_OPTS } from '@/lib/garden/pour-count';

// 푸어링 횟수 고르기 — 1~5번이 한 줄에 들어가게 폭을 다섯으로 나눈다(2026-12-17). '레시피 조절'과 푸어 시각 창이 같이 쓴다.
export default function PourCountField({ value, bare = false, onPick }: { value: number | null; bare?: boolean; onPick: (n: number) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!bare && <span className="text-caption text-muted-foreground">푸어링 횟수 (뜸 제외)</span>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}>
        {POUR_COUNT_OPTS.map((n) => (
          <button key={n} type="button" aria-label={`푸어링 ${n}번`} aria-pressed={value === n} onClick={() => onPick(n)} className={`ta-seg-item justify-center ${value === n ? 'ta-seg-on' : ''}`} style={{ height: 40, padding: 0 }}>
            {n}번
          </button>
        ))}
      </div>
    </div>
  );
}
